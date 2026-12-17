import CryptoKit
import Darwin
import Foundation
import ImageIO
import UniformTypeIdentifiers

let files = FileManager.default
let gallery = URL(fileURLWithPath: "assets/gallery", isDirectory: true)
let inbox = gallery.appendingPathComponent("private", isDirectory: true)
let imageTypes = ["jpg", "jpeg", "heic", "heif", "png", "webp", "avif"]
let videoTypes = ["mov", "mp4", "m4v"]

enum PhotoError: Error {
    case decode, render, encode, stripMetadata, unexpectedOutput, invalidFile
}

/// Decode the primary still, applying EXIF rotation and HEIF transforms before removing metadata.
func stillImage(_ source: CGImageSource, maxSize: Int?) throws -> CGImage {
    let index = CGImageSourceGetPrimaryImageIndex(source)
    guard let info = CGImageSourceCopyPropertiesAtIndex(source, index, nil) as? [String: Any],
          let width = info[kCGImagePropertyPixelWidth as String] as? Int,
          let height = info[kCGImagePropertyPixelHeight as String] as? Int else { throw PhotoError.decode }
    let longest = max(width, height)
    let options: [CFString: Any] = [
        kCGImageSourceCreateThumbnailFromImageAlways: true,
        kCGImageSourceCreateThumbnailWithTransform: true,
        kCGImageSourceThumbnailMaxPixelSize: min(maxSize ?? longest, longest)
    ]
    guard let frame = CGImageSourceCreateThumbnailAtIndex(source, index, options as CFDictionary)
    else { throw PhotoError.decode }

    // Render only pixels into a new sRGB canvas. Do not copy auxiliary images or source properties.
    guard let context = CGContext(data: nil, width: frame.width, height: frame.height,
                                  bitsPerComponent: 8, bytesPerRow: 0,
                                  space: CGColorSpace(name: CGColorSpace.sRGB)!,
                                  bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
    else { throw PhotoError.render }
    let rect = CGRect(x: 0, y: 0, width: frame.width, height: frame.height)
    context.setFillColor(gray: 1, alpha: 1)
    context.fill(rect)
    context.draw(frame, in: rect)
    guard let image = context.makeImage() else { throw PhotoError.render }
    return image
}

/// Encode a single JPEG and discard even the metadata added by the system encoder.
func encode(_ image: CGImage, scratch: URL) throws -> Data {
    guard let destination = CGImageDestinationCreateWithURL(scratch as CFURL, UTType.jpeg.identifier as CFString, 1, nil)
    else { throw PhotoError.encode }
    let options = [kCGImageDestinationLossyCompressionQuality: 0.90] as CFDictionary
    CGImageDestinationAddImage(destination, image, options)
    guard CGImageDestinationFinalize(destination) else { throw PhotoError.encode }

    let process = Process()
    process.executableURL = URL(fileURLWithPath: "/usr/bin/env")
    process.arguments = ["jpegtran", "-copy", "none", "-optimize", scratch.path]
    let pipe = Pipe()
    process.standardOutput = pipe
    try process.run()
    let jpeg = pipe.fileHandleForReading.readDataToEndOfFile()
    process.waitUntilExit()
    guard process.terminationStatus == 0, !jpeg.isEmpty else { throw PhotoError.stripMetadata }
    return jpeg
}

/// Derive public names from the clean image only, so dates and camera filenames stay private.
func publicName(_ jpeg: Data) -> String {
    let id = SHA256.hash(data: jpeg).prefix(12).map { String(format: "%02x", $0) }.joined()
    return "photo-\(id).jpg"
}

/// Check file identity and timestamps without reading the image bytes or following symlinks.
struct FileStamp: Codable, Equatable {
    let inode: UInt64
    let size: Int64
    let modified: Int64
    let changed: Int64

    /// Preserve nanosecond resolution for images replaced within the same second.
    init(_ url: URL) throws {
        var info = stat()
        guard lstat(url.path, &info) == 0, info.st_mode & S_IFMT == S_IFREG else {
            throw PhotoError.invalidFile
        }
        inode = info.st_ino
        size = info.st_size
        modified = Int64(info.st_mtimespec.tv_sec) * 1_000_000_000 + Int64(info.st_mtimespec.tv_nsec)
        changed = Int64(info.st_ctimespec.tv_sec) * 1_000_000_000 + Int64(info.st_ctimespec.tv_nsec)
    }
}

struct ImportRecord: Codable, Equatable {
    let source: FileStamp
    let filename: String
    let output: FileStamp
}

/// Reuse a verified export, or render a fresh still if either file has changed.
func importPhoto(_ url: URL, previous: ImportRecord?, output: URL, scratch: URL,
                 maxSize: Int?) throws -> (record: ImportRecord, added: Bool, skipped: Bool) {
    let stamp = try FileStamp(url)
    if let previous, previous.source == stamp,
       previous.filename.range(of: #"^photo-[a-f0-9]{24}\.jpg$"#, options: .regularExpression) != nil,
       (try? FileStamp(output.appendingPathComponent(previous.filename))) == previous.output {
        return (previous, false, true)
    }

    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil) else { throw PhotoError.decode }
    if !files.fileExists(atPath: scratch.path) {
        try files.createDirectory(at: scratch, withIntermediateDirectories: false, attributes: [.posixPermissions: 0o700])
    }
    let image = try stillImage(source, maxSize: maxSize)
    let data = try encode(image, scratch: scratch.appendingPathComponent("frame.jpg"))
    let name = publicName(data)
    let target = output.appendingPathComponent(name)
    let added = !files.fileExists(atPath: target.path)
    if added {
        try data.write(to: target, options: .atomic)
    } else {
        _ = try FileStamp(target)
        guard try Data(contentsOf: target) == data else { throw PhotoError.unexpectedOutput }
    }
    let record = ImportRecord(source: stamp, filename: name, output: try FileStamp(target))
    return (record, added, false)
}

/// Import stills without deleting originals or previously published files.
func importPhotos(fullSize: Bool) throws {
    let output = (fullSize ? inbox : gallery).appendingPathComponent(fullSize ? "full-size" : "public", isDirectory: true)
    let log = inbox.appendingPathComponent(fullSize ? ".imports-full-size.json" : ".imports.json")
    let scratch = files.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
    defer { if files.fileExists(atPath: scratch.path) { try? files.removeItem(at: scratch) } }
    for directory in [inbox, output] where !files.fileExists(atPath: directory.path) {
        try files.createDirectory(at: directory, withIntermediateDirectories: true)
    }
    let entries = try files.contentsOfDirectory(at: inbox, includingPropertiesForKeys: nil, options: [.skipsHiddenFiles])
    let photos = entries.filter { imageTypes.contains($0.pathExtension.lowercased()) }.sorted { $0.path < $1.path }
    let videos = entries.filter { videoTypes.contains($0.pathExtension.lowercased()) }.count
    let previous = (try? JSONDecoder().decode([String: ImportRecord].self, from: Data(contentsOf: log))) ?? [:]
    var mapping = [String: ImportRecord]()
    var added = 0
    var skipped = 0
    var failures = 0
    for (index, url) in photos.enumerated() {
        do {
            let name = url.lastPathComponent
            let result = try autoreleasepool {
                try importPhoto(url, previous: previous[name], output: output, scratch: scratch,
                                maxSize: fullSize ? nil : 2560)
            }
            mapping[name] = result.record
            if result.added { added += 1 }
            if result.skipped { skipped += 1 }
        } catch {
            failures += 1
            fputs("Failed input #\(index + 1) (\(url.pathExtension)): \(error)\n", stderr)
            if case PhotoError.stripMetadata = error { throw error }
        }
    }
    if mapping != previous {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        try encoder.encode(mapping).write(to: log, options: .atomic)
    }
    let unique = Set(mapping.values.map(\.filename)).count
    print("\(photos.count) inputs, \(skipped) unchanged, \(unique) unique stills, \(added) new, " +
          "\(mapping.count - unique) duplicates, \(videos) videos skipped, \(failures) failures.")
    if failures > 0 { throw PhotoError.decode }
}

let args = Array(CommandLine.arguments.dropFirst())
guard args.isEmpty || args == ["--full-size"] else {
    fputs("Usage: pnpm gallery [--full-size]\n", stderr)
    exit(2)
}
do {
    try importPhotos(fullSize: !args.isEmpty)
} catch {
    fputs("Gallery import failed: \(error)\n", stderr)
    exit(1)
}
