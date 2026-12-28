package dev.casmurrus.app

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.os.Bundle
import android.widget.ArrayAdapter
import android.widget.ListView
import android.widget.TextView

class CasmurrusWidgetConfigActivity : Activity() {

    private var appWidgetId = AppWidgetManager.INVALID_APPWIDGET_ID

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setResult(RESULT_CANCELED)

        appWidgetId = intent?.extras?.getInt(
            AppWidgetManager.EXTRA_APPWIDGET_ID,
            AppWidgetManager.INVALID_APPWIDGET_ID
        ) ?: AppWidgetManager.INVALID_APPWIDGET_ID

        if (appWidgetId == AppWidgetManager.INVALID_APPWIDGET_ID) {
            finish()
            return
        }

        setContentView(R.layout.casmurrus_widget_config)

        val listView = findViewById<ListView>(R.id.widget_config_list)
        val emptyView = findViewById<TextView>(R.id.widget_config_empty)
        listView.emptyView = emptyView

        val notes = CasmurrusWidgetProvider.loadNotes(this)
        val labels = notes.map { note ->
            val prefix = if (note.pinned) "★ " else ""
            "$prefix${note.title}"
        }

        val adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, labels)
        listView.adapter = adapter

        listView.setOnItemClickListener { _, _, position, _ ->
            val chosen = notes[position]
            CasmurrusWidgetProvider.saveSelectedNotePath(this, appWidgetId, chosen.absolutePath)

            val manager = AppWidgetManager.getInstance(this)
            CasmurrusWidgetProvider.updateWidget(this, manager, appWidgetId)

            val resultValue = Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
            setResult(RESULT_OK, resultValue)
            finish()
        }
    }
}
