import Foundation

/// Single-producer single-consumer ring buffer for real-time audio threads.
/// No allocations or locks occur inside write/read.
final class LockFreeRingBuffer {
  private let capacity: Int
  private let mask: Int
  private let buffer: UnsafeMutablePointer<Float>

  // Monotonically increasing sample counters (aligned Int is single-instruction atomic on 64-bit Apple targets).
  private var writeIndex: Int = 0
  private var readIndex: Int = 0

  init(capacityPowerOfTwo: Int = 16384) {
    let cap = max(1024, capacityPowerOfTwo)
    self.capacity = cap
    self.mask = cap - 1
    self.buffer = UnsafeMutablePointer<Float>.allocate(capacity: cap)
    self.buffer.initialize(repeating: 0, count: cap)
  }

  deinit {
    buffer.deinitialize(count: capacity)
    buffer.deallocate()
  }

  func reset() {
    readIndex = 0
    writeIndex = 0
  }

  func availableToRead() -> Int {
    let w = writeIndex
    let r = readIndex
    return max(0, w - r)
  }

  func write(from source: UnsafePointer<Float>, count: Int, maxLatencySamples: Int) {
    if count <= 0 { return }
    let w = writeIndex
    let r = readIndex

    // If buffer already holds more than maxLatencySamples (clock drift), skip oldest samples
    let available = w - r
    if available > maxLatencySamples {
      readIndex = w - maxLatencySamples
    }

    let freeSpace = capacity - (w - readIndex)
    let toWrite = min(count, max(0, freeSpace))
    for i in 0..<toWrite {
      buffer[(w + i) & mask] = source[i]
    }
    writeIndex = w + toWrite
  }

  /// Writes mono downmix from a multi-channel non-interleaved or mono buffer.
  func writeMono(sampleAt: (Int) -> Float, count: Int, maxLatencySamples: Int) {
    if count <= 0 { return }
    let w = writeIndex
    let r = readIndex
    let available = w - r
    if available > maxLatencySamples {
      readIndex = w - maxLatencySamples
    }

    let freeSpace = capacity - (w - readIndex)
    let toWrite = min(count, max(0, freeSpace))
    for i in 0..<toWrite {
      buffer[(w + i) & mask] = sampleAt(i)
    }
    writeIndex = w + toWrite
  }

  @discardableResult
  func read(into destination: UnsafeMutablePointer<Float>, count: Int) -> Int {
    if count <= 0 { return 0 }
    let w = writeIndex
    let r = readIndex
    let available = max(0, w - r)
    let toRead = min(count, available)

    for i in 0..<toRead {
      destination[i] = buffer[(r + i) & mask]
    }
    if toRead < count {
      for i in toRead..<count {
        destination[i] = 0
      }
    }
    readIndex = r + toRead
    return toRead
  }
}
