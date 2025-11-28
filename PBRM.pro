QT += core gui opengl openglwidgets

CONFIG += c++17
CONFIG -= app_bundle

TEMPLATE = app

SOURCES += \
    graphics/Shader.cpp \
    main.cpp \
    qt/Viewport.cpp \
	graphics/Mesh.cpp \
	graphics/Texture.cpp \
	graphics/EnvironmentMap.cpp \

HEADERS += \
    qt/Viewport.h \
	math/Mathematics.h \
	math/Matrix3.h \
	math/Matrix4.h \
	math/Quaternion.h \
	math/Transformation.h \
	math/Vector2.h \
	math/Vector3.h \
	math/Vector4.h \
	graphics/Camera.h \
	graphics/Color3.h \
	graphics/Color4.h \
	graphics/Face.h \
	graphics/Mesh.h \
	graphics/MouseCamera.h \
	graphics/Shader.h \
	graphics/Texture.h \
	graphics/Vertex.h \
	graphics/EnvironmentMap.h \
	graphics/Light.h \

CONFIG(debug, debug|release) {
    BUILD_TYPE = debug
} else {
    BUILD_TYPE = release
}
QMAKE_POST_LINK += $$QMAKE_COPY_DIR $$shell_quote($$PWD/assets) $$shell_quote($$OUT_PWD/$$BUILD_TYPE/assets)
