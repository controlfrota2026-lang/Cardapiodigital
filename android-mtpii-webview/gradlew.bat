@echo off
setlocal
set SCRIPT_DIR=%~dp0
set CLASSPATH=%SCRIPT_DIR%gradle\wrapper\gradle-wrapper.jar
if not exist "%CLASSPATH%" (
  echo Missing gradle-wrapper.jar. Open this project in Android Studio and let it generate the wrapper, or copy the wrapper jar from a Gradle installation.
  exit /b 1
)
java -classpath "%CLASSPATH%" org.gradle.wrapper.GradleWrapperMain %*
