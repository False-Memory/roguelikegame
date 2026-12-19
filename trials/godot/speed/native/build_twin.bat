@echo off
rem Builds the plain C twin (twin.c) twice: /fp:precise and /fp:strict. Output in trials\godot\out\speed\ (not committed).
rem Needs the C compiler cl: run from a "x64 Native Tools" prompt, or set VCVARS to vcvars64.bat.
rem Run: ..\..\out\speed\twin_precise.exe [warm=1000] [n=10000] [reps]   (prints the same hashes as js\node_bench.cjs)
setlocal
cd /d "%~dp0"
set "OUT=%~dp0..\..\out\speed"
if not exist "%OUT%" mkdir "%OUT%"
where cl >nul 2>nul
if errorlevel 1 if defined VCVARS call "%VCVARS%" >nul
where cl >nul 2>nul
if errorlevel 1 call "%ProgramFiles%\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars64.bat" >nul 2>nul
where cl >nul 2>nul
if errorlevel 1 ( echo The C compiler cl was not found: set VCVARS to vcvars64.bat. & exit /b 1 )
cl /nologo /O2 /fp:precise /W3 twin.c /Fe:"%OUT%\twin_precise.exe" /Fo:"%OUT%\twin_precise.obj" || exit /b 1
cl /nologo /O2 /fp:strict /W3 twin.c /Fe:"%OUT%\twin_strict.exe" /Fo:"%OUT%\twin_strict.obj" || exit /b 1
