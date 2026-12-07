#!/usr/bin/env bash
# Baut die signierte APK ohne Gradle (aapt2 + javac + d8 + zipalign + apksigner).
# Keystore liegt bewusst NICHT im Repo: KEYSTORE_DIR (Standard: ../trading-journal-private/keystore)
set -euo pipefail
cd "$(dirname "$0")"
VERSION_NAME=${1:-1.0.0}; VERSION_CODE=${2:-1}
export JAVA_HOME=${JAVA_HOME:-$HOME/jdk17}; export PATH=$JAVA_HOME/bin:$PATH
SDK=${ANDROID_HOME:-$HOME/android-sdk}; BT=$SDK/build-tools/34.0.0; JAR=$SDK/platforms/android-34/android.jar
KS=${KEYSTORE_DIR:-$(cd ../.. && pwd)/trading-journal-private/keystore}
SRC=app/src/main; OUT=out
rm -rf $OUT; mkdir -p $OUT/res $OUT/gen $OUT/classes $OUT/dex
$BT/aapt2 compile --dir $SRC/res -o $OUT/res/res.zip
$BT/aapt2 link -o $OUT/unsigned.apk -I $JAR --manifest $SRC/AndroidManifest.xml \
  -A $SRC/assets --java $OUT/gen --min-sdk-version 24 --target-sdk-version 34 \
  --version-code $VERSION_CODE --version-name $VERSION_NAME $OUT/res/res.zip
javac --release 11 -classpath $JAR -d $OUT/classes $(find $SRC/java $OUT/gen -name '*.java')
$BT/d8 --release --min-api 24 --lib $JAR --output $OUT/dex $(find $OUT/classes -name '*.class')
python3 -c "import zipfile,sys; z=zipfile.ZipFile(sys.argv[1],'a',zipfile.ZIP_DEFLATED); z.write(sys.argv[2],'classes.dex'); z.close()" $OUT/unsigned.apk $OUT/dex/classes.dex
$BT/zipalign -f -p 4 $OUT/unsigned.apk $OUT/aligned.apk
$BT/apksigner sign --ks $KS/release.jks --ks-key-alias tradingjournal --ks-pass file:$KS/keystore-password.txt \
  --out $OUT/Trading-Journal.apk $OUT/aligned.apk
rm -f $OUT/Trading-Journal.apk.idsig
echo "OK: $OUT/Trading-Journal.apk"
