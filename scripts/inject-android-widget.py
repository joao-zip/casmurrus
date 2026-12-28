#!/usr/bin/env python3
"""Injects the native Casmurrus Android home screen widget into src-tauri/gen/android."""

import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WIDGET_SRC = ROOT / "android-widget"
ANDROID_MAIN = ROOT / "src-tauri" / "gen" / "android" / "app" / "src" / "main"
JAVA_PKG_DIR = ANDROID_MAIN / "java" / "dev" / "casmurrus" / "app"
RES_DIR = ANDROID_MAIN / "res"
MANIFEST = ANDROID_MAIN / "AndroidManifest.xml"

COMPONENT_XML = """        <receiver
            android:name=".CasmurrusWidgetProvider"
            android:exported="true">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
                <action android:name="dev.casmurrus.app.WIDGET_REFRESH" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/casmurrus_widget_info" />
        </receiver>
        <activity
            android:name=".CasmurrusWidgetConfigActivity"
            android:exported="true"
            android:theme="@android:style/Theme.Material.NoActionBar">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_CONFIGURE" />
            </intent-filter>
        </activity>
"""


def main() -> None:
    if not ANDROID_MAIN.exists():
        raise SystemExit(f"Android project not found at {ANDROID_MAIN}")

    JAVA_PKG_DIR.mkdir(parents=True, exist_ok=True)
    for kt_file in WIDGET_SRC.glob("*.kt"):
        shutil.copy2(kt_file, JAVA_PKG_DIR / kt_file.name)

    for sub in ("drawable", "layout", "xml"):
        src_dir = WIDGET_SRC / "res" / sub
        dst_dir = RES_DIR / sub
        dst_dir.mkdir(parents=True, exist_ok=True)
        for item in src_dir.iterdir():
            if item.is_file():
                shutil.copy2(item, dst_dir / item.name)

    manifest_text = MANIFEST.read_text(encoding="utf-8")
    if "CasmurrusWidgetProvider" not in manifest_text:
        if "</application>" not in manifest_text:
            raise SystemExit("Could not find </application> in AndroidManifest.xml")
        manifest_text = manifest_text.replace(
            "</application>", f"{COMPONENT_XML}    </application>", 1
        )
        MANIFEST.write_text(manifest_text, encoding="utf-8")

    print("Casmurrus Android widget injected successfully.")


if __name__ == "__main__":
    main()
