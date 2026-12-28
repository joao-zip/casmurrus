package dev.casmurrus.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import java.io.File

class CasmurrusWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (appWidgetId in appWidgetIds) {
            updateWidget(context, appWidgetManager, appWidgetId)
        }
    }

    override fun onDeleted(context: Context, appWidgetIds: IntArray) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
        for (id in appWidgetIds) {
            prefs.remove(KEY_PREFIX + id)
        }
        prefs.apply()
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action == ACTION_REFRESH) {
            val manager = AppWidgetManager.getInstance(context)
            val component = ComponentName(context, CasmurrusWidgetProvider::class.java)
            val ids = manager.getAppWidgetIds(component)
            for (id in ids) {
                updateWidget(context, manager, id)
            }
        }
    }

    data class ParsedNote(
        val absolutePath: String,
        val title: String,
        val pinned: Boolean,
        val modifiedMs: Long,
        val openTasks: List<String>,
        val bodyLines: List<String>
    )

    companion object {
        const val ACTION_REFRESH = "dev.casmurrus.app.WIDGET_REFRESH"
        private const val PREFS_NAME = "casmurrus_widget_prefs"
        private const val KEY_PREFIX = "note_path_"

        fun saveSelectedNotePath(context: Context, appWidgetId: Int, path: String) {
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_PREFIX + appWidgetId, path)
                .apply()
        }

        private fun getSelectedNotePath(context: Context, appWidgetId: Int): String? {
            return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getString(KEY_PREFIX + appWidgetId, null)
        }

        private fun collectMarkdownFiles(dir: File, out: MutableList<File>) {
            val children = dir.listFiles() ?: return
            for (child in children) {
                if (child.name.startsWith(".")) continue
                if (child.isDirectory) {
                    if (child.name == "assets") continue
                    collectMarkdownFiles(child, out)
                } else if (child.isFile && child.name.endsWith(".md", ignoreCase = true)) {
                    out.add(child)
                }
            }
        }

        private fun parseNote(file: File): ParsedNote? {
            val raw = runCatching { file.readText(Charsets.UTF_8) }.getOrNull() ?: return null
            var title = file.nameWithoutExtension
            var pinned = false
            var body = raw

            if (raw.startsWith("---")) {
                val endIdx = raw.indexOf("\n---", startIndex = 3)
                if (endIdx != -1) {
                    val fm = raw.substring(3, endIdx)
                    body = raw.substring(endIdx + 4)
                    for (line in fm.lines()) {
                        val trimmed = line.trim()
                        if (trimmed.startsWith("title:", ignoreCase = true)) {
                            val v = trimmed.substringAfter(":").trim().trim('"', '\'')
                            if (v.isNotEmpty()) title = v
                        } else if (trimmed.startsWith("pinned:", ignoreCase = true)) {
                            val v = trimmed.substringAfter(":").trim().lowercase()
                            pinned = (v == "true")
                        }
                    }
                }
            }

            val openTasks = mutableListOf<String>()
            val bodyLines = mutableListOf<String>()
            val taskRegex = Regex("""^\s*[-*+]\s+\[\s\]\s+(.+)$""")

            for (line in body.lines()) {
                val trimmed = line.trim()
                if (trimmed.isEmpty()) continue
                val taskMatch = taskRegex.find(trimmed)
                if (taskMatch != null) {
                    openTasks.add(taskMatch.groupValues[1].trim())
                    continue
                }
                if (trimmed.startsWith("#")) {
                    if (title == file.nameWithoutExtension) {
                        val h = trimmed.trimStart('#').trim()
                        if (h.isNotEmpty()) title = h
                    }
                    continue
                }
                val clean = trimmed
                    .replace(Regex("""[*_`~]"""), "")
                    .replace(Regex("""\[\[([^|\]]+)\|?([^\]]*)\]\]""")) { m ->
                        if (m.groupValues[2].isNotEmpty()) m.groupValues[2] else m.groupValues[1]
                    }
                if (clean.isNotEmpty() && bodyLines.size < 4) {
                    bodyLines.add(clean)
                }
            }

            return ParsedNote(
                absolutePath = file.absolutePath,
                title = title,
                pinned = pinned,
                modifiedMs = file.lastModified(),
                openTasks = openTasks,
                bodyLines = bodyLines
            )
        }

        fun loadNotes(context: Context): List<ParsedNote> {
            val notesDir = File(context.filesDir, "notes")
            if (!notesDir.exists()) return emptyList()
            val files = mutableListOf<File>()
            collectMarkdownFiles(notesDir, files)
            return files
                .mapNotNull { parseNote(it) }
                .sortedWith(
                    compareByDescending<ParsedNote> { it.pinned }
                        .thenByDescending { it.modifiedMs }
                )
        }

        fun updateWidget(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetId: Int
        ) {
            val views = RemoteViews(context.packageName, R.layout.casmurrus_widget)
            val selectedPath = getSelectedNotePath(context, appWidgetId)

            val selectedNote = selectedPath?.let { path ->
                val f = File(path)
                if (f.exists()) parseNote(f) else null
            }
            val note = selectedNote ?: loadNotes(context).firstOrNull()

            if (note == null) {
                views.setTextViewText(R.id.widget_header_title, "Casmurrus")
                views.setTextViewText(R.id.widget_line_1, "Nenhuma nota ainda.")
                views.setTextViewText(R.id.widget_line_2, "Toque para abrir o Casmurrus")
                views.setTextViewText(R.id.widget_line_3, "")
                views.setTextViewText(R.id.widget_line_4, "")
            } else {
                views.setTextViewText(R.id.widget_header_title, note.title)
                val displayLines = if (note.openTasks.isNotEmpty()) {
                    note.openTasks.take(4).map { "☐ $it" }
                } else {
                    note.bodyLines.take(4)
                }

                val ids = intArrayOf(
                    R.id.widget_line_1,
                    R.id.widget_line_2,
                    R.id.widget_line_3,
                    R.id.widget_line_4
                )
                for (i in ids.indices) {
                    val fallback = if (i == 0 && displayLines.isEmpty()) "(Nota vazia)" else ""
                    views.setTextViewText(ids[i], displayLines.getOrElse(i) { fallback })
                }
            }

            // Tap widget body -> open app
            val openIntent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val openPending = PendingIntent.getActivity(
                context,
                appWidgetId,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_root, openPending)

            // Tap refresh button -> reload widget
            val refreshIntent = Intent(context, CasmurrusWidgetProvider::class.java).apply {
                action = ACTION_REFRESH
            }
            val refreshPending = PendingIntent.getBroadcast(
                context,
                10000 + appWidgetId,
                refreshIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_refresh_btn, refreshPending)

            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }
}
