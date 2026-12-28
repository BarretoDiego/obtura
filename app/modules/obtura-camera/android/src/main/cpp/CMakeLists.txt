cmake_minimum_required(VERSION 3.22.1)
project(obtura_telemetry LANGUAGES CXX)

add_library(obtura_telemetry SHARED frame_telemetry.cpp frame_telemetry_jni.cpp)
target_compile_features(obtura_telemetry PRIVATE cxx_std_20)
set_target_properties(obtura_telemetry PROPERTIES CXX_VISIBILITY_PRESET hidden)
