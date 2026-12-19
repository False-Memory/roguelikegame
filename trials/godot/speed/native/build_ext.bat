@echo off
rem Builds the TwinNative GDExtension (twin_ext.c) for Windows x86_64 and installs it in ..\proj (Visual Studio C++).
rem   set GODOT=<the Godot 4.8 console program>
rem   build_ext.bat
rem Needs: the C compiler cl. Either run this from a "x64 Native Tools" prompt, or set VCVARS to vcvars64.bat;
rem without either, the Visual Studio 2022 Community location under %%ProgramFiles%% is tried.
rem The header gdextension_interface.h is NOT in the repository: Godot writes it. This script makes it with
rem   "%%GODOT%%" --headless --dump-gdextension-interface
rem in trials\godot\out\speed\api\ (not committed) and compiles against that folder.
rem Output: ..\proj\bin\twin_ext.dll, and ..\proj\twin.gdextension + ..\proj\fight_native.gd copied from godot\.
rem These three are build output: do not commit them (the project prints errors when the .gdextension is there
rem without its DLL). Remove them again to get the plain project back.
setlocal
cd /d "%~dp0"
set "OUT=%~dp0..\..\out\speed"
set "API=%OUT%\api"
if not exist "%API%" mkdir "%API%"
if not exist "%API%\gdextension_interface.h" (
  if not defined GODOT ( echo Set GODOT to the Godot 4.8 console program. & exit /b 1 )
  pushd "%API%"
  "%GODOT%" --headless --dump-gdextension-interface
  popd
)
if not exist "%API%\gdextension_interface.h" ( echo Godot did not write gdextension_interface.h in %API% & exit /b 1 )
where cl >nul 2>nul
if errorlevel 1 if defined VCVARS call "%VCVARS%" >nul
where cl >nul 2>nul
if errorlevel 1 call "%ProgramFiles%\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars64.bat" >nul 2>nul
where cl >nul 2>nul
if errorlevel 1 ( echo The C compiler cl was not found: set VCVARS to vcvars64.bat. & exit /b 1 )
if not exist ..\proj\bin mkdir ..\proj\bin
cl /nologo /O2 /fp:precise /W3 /LD /MT /I "%API%" twin_ext.c /Fe:..\proj\bin\twin_ext.dll /Fo:"%OUT%\twin_ext.obj" || exit /b 1
copy /y godot\twin.gdextension ..\proj\ >nul
copy /y godot\twin.gdextension.uid ..\proj\ >nul
copy /y godot\fight_native.gd ..\proj\ >nul
copy /y godot\fight_native.gd.uid ..\proj\ >nul
echo Built ..\proj\bin\twin_ext.dll; run: "%%GODOT%%" --headless --path ..\proj --import, then the jobs native:1,native:4
