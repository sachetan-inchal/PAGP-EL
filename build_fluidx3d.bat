@echo off
set "PATH=C:\Users\rishi\AppData\Local\Microsoft\WinGet\Packages\BrechtSanders.WinLibs.POSIX.UCRT_Microsoft.Winget.Source_8wekyb3d8bbwe\mingw64\bin;%PATH%"
if not exist bin mkdir bin
echo [BUILD] Compiling FluidX3D with MinGW64 GCC 16.2.0...
g++ -std=c++17 -O3 -pthread -Wno-comment -I./src/OpenCL/include src/graphics.cpp src/info.cpp src/kernel.cpp src/lbm.cpp src/lodepng.cpp src/main.cpp src/setup.cpp src/shapes.cpp -L./src/OpenCL/lib -lOpenCL -lgdi32 -luser32 -o bin/FluidX3D.exe
if %ERRORLEVEL% neq 0 (
    echo [ERROR] FluidX3D build failed with error code %ERRORLEVEL%
    exit /b %ERRORLEVEL%
)
echo [SUCCESS] bin/FluidX3D.exe built successfully!
