package dev.fhr.pdf

// The few words the app and the isolated service say to each other. A request carries two file descriptors: the PDF to read ("in") and the pipe the answer is written to ("out").
// The answer on the pipe is binary (DataOutputStream, big-endian); the reply message carries only a status word and whether the service really is isolated.
internal object Protocol {
  const val OP_INSPECT = 1
  const val OP_RENDER = 2
  const val OP_PICTURE = 3
  const val REPLY = 100

  const val KEY_IN = "in"
  const val KEY_OUT = "out"
  const val KEY_PAGE = "page"
  const val KEY_WIDTH = "width"
  const val KEY_PICTURE = "picture"
  const val KEY_STATUS = "status"
  const val KEY_ISOLATED = "isolated"
  const val KEY_PID = "pid"
  const val KEY_RENDER_W = "renderWidth"
  const val KEY_RENDER_H = "renderHeight"
  const val KEY_NON_BLANK = "nonBlank"

  // Status words. Faults leave the service as these codes and nothing else: no message of an exception, no value of the file.
  const val OK = "ok"
  const val OOM = "oom"
  const val CRASH = "crash"
  const val PASSWORD = "password"
  const val BAD_PDF = "bad_pdf"

  // Limits that keep the service inside memory it can have: the longest side of a rendered page, and the bitmap size.
  const val MAX_RENDER_WIDTH = 2048
  const val MAX_RENDER_HEIGHT = 4096
  const val MAX_BITMAP_BYTES = 64L * 1024 * 1024
}
