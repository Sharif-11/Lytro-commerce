package app.lytro.print

import androidx.core.content.FileProvider

/** Share as PDF's provider, a class of its own so it never clashes with another library's FileProvider. */
class LytroPrintFileProvider : FileProvider()
