#!/usr/bin/env bash
# Builds the Doravo Core Android app WITHOUT Gradle (works on a 1 GB machine).
# Output: out/Doravo-Core-<version>.apk (sideload) and out/Doravo-Core-<version>.aab (Google Play).
# Needs (see README.md): $ANDROID_TOOLS with bt/ (build-tools 36), android-36/android.jar, jdk/ (17), bundletool.jar
set -euo pipefail
cd "$(dirname "$0")"
T="${ANDROID_TOOLS:-/home/user/.cache/android}"
BT="$T/bt"; JAR="$T/android-36/android.jar"; J="$T/jdk/bin"; BUNDLETOOL="$T/bundletool.jar"
for f in "$BT/aapt2" "$BT/d8" "$BT/zipalign" "$BT/apksigner" "$JAR" "$J/javac" "$BUNDLETOOL"; do
  [ -e "$f" ] || { echo "Missing $f (see README.md: toolchain)"; exit 1; }
done
export JAVA_HOME="$T/jdk" PATH="$J:$PATH"

prop() { grep -E "^$1=" app.properties | cut -d= -f2-; }
VCODE=$(prop versionCode); VNAME=$(prop versionName); MIN=$(prop minSdk); TARGET=$(prop targetSdk)
KP=keys/keystore.properties
STOREPW=$(grep -E '^storePassword=' $KP | cut -d= -f2-); KEYPW=$(grep -E '^keyPassword=' $KP | cut -d= -f2-)
ALIAS=$(grep -E '^keyAlias=' $KP | cut -d= -f2-); STORE=keys/$(grep -E '^storeFile=' $KP | cut -d= -f2-)

rm -rf build && mkdir -p build/gen build/classes build/dex out
sed -i "s/VERSION = \"[^\"]*\"/VERSION = \"$VNAME\"/" src/ke/co/doravocore/app/BuildInfo.java

echo "== resources"
"$BT/aapt2" compile --dir res -o build/res.zip
LINK=(-I "$JAR" --manifest AndroidManifest.xml -A assets --min-sdk-version "$MIN" --target-sdk-version "$TARGET"
      --version-code "$VCODE" --version-name "$VNAME" --auto-add-overlay build/res.zip)
"$BT/aapt2" link "${LINK[@]}" --java build/gen -o build/base.apk
# The Google Play bundle has no in-app updater (Play updates the app; Play does not allow self-updating apps).
grep -v -E 'REQUEST_INSTALL_PACKAGES|UPDATE_PACKAGES_WITHOUT_USER_ACTION' AndroidManifest.xml > build/AndroidManifest.play.xml
PLAY_LINK=("${LINK[@]}"); PLAY_LINK[3]=build/AndroidManifest.play.xml
"$BT/aapt2" link "${PLAY_LINK[@]}" --proto-format -o build/proto.apk

echo "== java"
find src build/gen -name '*.java' > build/sources.txt
javac -source 8 -target 8 -bootclasspath "$JAR" -encoding UTF-8 -Xlint:-options -d build/classes @build/sources.txt
"$BT/d8" --release --min-api "$MIN" --lib "$JAR" --output build/dex $(find build/classes -name '*.class')

echo "== apk"
cp build/base.apk build/unsigned.apk
(cd build/dex && zip -q -X ../unsigned.apk classes.dex)
"$BT/zipalign" -f -p 4 build/unsigned.apk build/aligned.apk
APK="out/Doravo-Core-$VNAME.apk"
"$BT/apksigner" sign --ks "$STORE" --ks-key-alias "$ALIAS" --ks-pass "pass:$STOREPW" --key-pass "pass:$KEYPW" \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true --out "$APK" build/aligned.apk
"$BT/apksigner" verify --min-sdk-version "$MIN" "$APK"
rm -f "$APK.idsig"

echo "== aab (Google Play)"
mkdir -p build/module && (cd build/module && unzip -q ../proto.apk)
mkdir -p build/bundle/base/manifest build/bundle/base/dex
mv build/module/AndroidManifest.xml build/bundle/base/manifest/
mv build/module/resources.pb build/bundle/base/
[ -d build/module/res ] && mv build/module/res build/bundle/base/
[ -d build/module/assets ] && mv build/module/assets build/bundle/base/
cp build/dex/classes.dex build/bundle/base/dex/
(cd build/bundle/base && zip -q -r -X ../../base.zip .)
AAB="out/Doravo-Core-$VNAME.aab"
rm -f "$AAB"
java -jar "$BUNDLETOOL" build-bundle --modules=build/base.zip --output="$AAB"
jarsigner -sigalg SHA256withRSA -digestalg SHA-256 -keystore "$STORE" -storepass "$STOREPW" -keypass "$KEYPW" "$AAB" "$ALIAS" > /dev/null
java -jar "$BUNDLETOOL" validate --bundle="$AAB" > /dev/null

ls -la out/
echo "Built $APK and $AAB (versionCode $VCODE)"
