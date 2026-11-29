/* Klankstroom — zet de eigen Android-plugin en rechten in het door Capacitor gegenereerde android-project.
   Gebruik: npx cap add android && node scripts/patch-android.js && npx cap sync android */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const app = path.join(root, 'android', 'app', 'src', 'main');
if (!fs.existsSync(app)) { console.error('android/ ontbreekt: eerst "npx cap add android"'); process.exit(1); }

// 1. Java-bestanden kopiëren
const pkgDir = path.join(app, 'java', 'nl', 'endless', 'klankstroom');
fs.mkdirSync(pkgDir, { recursive: true });
for (const f of ['MediaScanPlugin.java', 'PlaybackService.java', 'StreamProxy.java', 'SystemDump.java', 'MtcBridge.java', 'BootReceiver.java'])
  fs.copyFileSync(path.join(root, 'android-plugin', f), path.join(pkgDir, f));

// 2. Plugin registreren in MainActivity
const mainFile = path.join(pkgDir, 'MainActivity.java');
let main = fs.readFileSync(mainFile, 'utf8');
if (!main.includes('MediaScanPlugin')) {
  main = main.replace(/public class MainActivity extends BridgeActivity \{\s*\}/,
`import android.os.Bundle;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MediaScanPlugin.class);
        super.onCreate(savedInstanceState);
    }
}`);
  fs.writeFileSync(mainFile, main);
}

// 3. AndroidManifest: rechten, dienst, FM-apps zichtbaar, Spotify-deeplink
const manFile = path.join(app, 'AndroidManifest.xml');
let man = fs.readFileSync(manFile, 'utf8');
const perms = [
  'android.permission.READ_MEDIA_AUDIO',
  'android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
  'android.permission.WAKE_LOCK',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.ACCESS_WIFI_STATE',
  'android.permission.RECORD_AUDIO',
  'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.RECEIVE_BOOT_COMPLETED'
];
for (const p of perms) {
  const name = p.split('"')[0];
  if (!man.includes(`"${name}"`)) man = man.replace('</manifest>', `    <uses-permission android:name="${p}" />\n</manifest>`);
}
if (!man.includes('android.hardware.usb.host')) man = man.replace('</manifest>', '    <uses-feature android:name="android.hardware.usb.host" android:required="false" />\n</manifest>');
if (!man.includes('<queries>')) {
  const fm = ['com.android.fmradio', 'com.caf.fmradio', 'com.sec.android.app.fm', 'com.motorola.fmplayer', 'com.miui.fm', 'com.miui.fmradio',
    'com.huawei.android.FMRadio', 'com.sonyericsson.fmradio', 'com.sony.fmradio', 'com.lge.fmradio', 'com.mediatek.fmradio', 'com.mediatek.FMRadio',
    'com.android.FMRadio', 'com.zte.fmradio', 'com.oppo.fmradio', 'com.coloros.fmradio', 'com.vivo.FMRadio', 'com.asus.fmradio', 'com.htc.fm', 'com.nothing.fmradio'];
  man = man.replace('</manifest>', `    <queries>\n${fm.map(p => `        <package android:name="${p}" />`).join('\n')}
        <intent>
            <action android:name="android.intent.action.MAIN" />
            <category android:name="android.intent.category.LAUNCHER" />
        </intent>\n    </queries>\n</manifest>`);
}
if (!man.includes('PlaybackService')) {
  man = man.replace('</application>',
    '        <service android:name=".PlaybackService" android:exported="false" android:foregroundServiceType="mediaPlayback" />\n    </application>');
}
if (!man.includes('BootReceiver')) {
  man = man.replace('</application>', `        <receiver android:name=".BootReceiver" android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.QUICKBOOT_POWERON" />
                <action android:name="com.microntek.acc" />
                <action android:name="com.microntek.bootcheck" />
            </intent-filter>
        </receiver>
    </application>`);
}
if (!man.includes('nl.endless.klankstroom" android:host="spotify')) {
  man = man.replace(/(<activity[^>]*MainActivity[\s\S]*?)(<\/activity>)/,
    `$1    <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="nl.endless.klankstroom" android:host="spotify" />
            </intent-filter>
        $2`);
}
// Android TV: op het tv-startscherm (leanback), banner, geen touchscreen nodig
if (!man.includes('LEANBACK_LAUNCHER')) {
  man = man.replace(/(<activity[^>]*MainActivity[\s\S]*?<category android:name="android\.intent\.category\.LAUNCHER" \/>)/,
    '$1\n                <category android:name="android.intent.category.LEANBACK_LAUNCHER" />');
}
if (!man.includes('android.software.leanback')) man = man.replace('</manifest>', '    <uses-feature android:name="android.software.leanback" android:required="false" />\n</manifest>');
if (!man.includes('android.hardware.touchscreen')) man = man.replace('</manifest>', '    <uses-feature android:name="android.hardware.touchscreen" android:required="false" />\n</manifest>');
if (!man.includes('android:banner')) {
  const bannerDir = path.join(app, 'res', 'drawable-xhdpi');
  fs.mkdirSync(bannerDir, { recursive: true });
  fs.copyFileSync(path.join(__dirname, 'android-tv', 'banner.png'), path.join(bannerDir, 'tv_banner.png'));
  man = man.replace('<application', '<application android:banner="@drawable/tv_banner"');
}
if (!man.includes('usesCleartextTraffic')) man = man.replace('<application', '<application android:usesCleartextTraffic="true"');
fs.writeFileSync(manFile, man);
// 4. Vaste ondertekeningssleutel + oplopend versienummer, zodat een nieuwe APK over de oude heen installeert
const gradleFile = path.join(root, 'android', 'app', 'build.gradle');
let gradle = fs.readFileSync(gradleFile, 'utf8');
if (!gradle.includes('signingConfigs')) {
  gradle = gradle.replace(/versionCode \d+/, "versionCode ((System.getenv('BUILD_NUMBER') ?: '1') as Integer)")
    .replace(/versionName "[^"]*"/, "versionName \"1.0.\" + (System.getenv('BUILD_NUMBER') ?: '0')")
    .replace('    buildTypes {', `    signingConfigs {
        klankstroom {
            storeFile file('../../signing/klankstroom.jks')
            storePassword 'klankstroom'
            keyAlias 'klankstroom'
            keyPassword 'klankstroom'
        }
    }
    buildTypes {
        debug { signingConfig signingConfigs.klankstroom }`)
    .replace(/release \{\n(\s*)minifyEnabled false/, "release {\n$1signingConfig signingConfigs.klankstroom\n$1minifyEnabled false");
  fs.writeFileSync(gradleFile, gradle);
}
console.log('Android-project gepatcht ✔');
