/*
 * Copyright (c) Saint Louis University (SLU)
 * Graphics and eXtended Reality (GXR) Laboratory
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
 * THE SOFTWARE.
 */
#include "EnvironmentMap.h"
#include <sstream>
#include <iostream>
#include <QString>
#include <QImage>
#include <QOpenGLFunctions_4_1_Core>
#include <QOpenGLVersionFunctionsFactory>

namespace graphics {

static unsigned int targets[6] = {
	GL_TEXTURE_CUBE_MAP_POSITIVE_X_EXT,
	GL_TEXTURE_CUBE_MAP_NEGATIVE_X_EXT,
	GL_TEXTURE_CUBE_MAP_POSITIVE_Y_EXT,
	GL_TEXTURE_CUBE_MAP_NEGATIVE_Y_EXT,
	GL_TEXTURE_CUBE_MAP_POSITIVE_Z_EXT,
	GL_TEXTURE_CUBE_MAP_NEGATIVE_Z_EXT
};

const char* cube_face_names[6] = {
    "_posx",	//_right	-> +x (posx)
	"_negx",	//_left		-> -x (negx)
	"_posy",	//_top		-> +y (posy)
	"_negy",	//_bottom	-> -y (negy)
    "_posz",	//_back		-> -z (posz)
    "_negz",	//_front	-> +z (negz)
};

EnvironmentMap::EnvironmentMap() {
    this->id = 0;
}

EnvironmentMap::~EnvironmentMap() {}

bool EnvironmentMap::load(const std::string& basename, std::string ext) {
    if ( basename.length() == 0 ) return false;
    std::stringstream stream;

    auto f = QOpenGLVersionFunctionsFactory::get<QOpenGLFunctions_4_1_Core>(QOpenGLContext::currentContext());

    f->glGenTextures(1, &this->id);
	f->glBindTexture(GL_TEXTURE_CUBE_MAP, this->id);
	f->glTexParameteri(GL_TEXTURE_CUBE_MAP, GL_TEXTURE_MIN_FILTER, GL_LINEAR_MIPMAP_LINEAR);
    f->glTexParameteri(GL_TEXTURE_CUBE_MAP, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE);
	f->glTexParameteri(GL_TEXTURE_CUBE_MAP, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE);
	f->glTexParameteri(GL_TEXTURE_CUBE_MAP, GL_TEXTURE_WRAP_R, GL_CLAMP_TO_EDGE);

    for ( unsigned int i = 0; i < 6; i++ ) {
        stream << basename << cube_face_names[i] << "." << ext;
		std::cout << "Loading: " << stream.str() << " cubemap image." << std::endl;
        this->load(targets[i], stream.str());
        stream.str("");
    }

	f->glGenerateMipmap(GL_TEXTURE_CUBE_MAP);

    return true;
}

void EnvironmentMap::bind() {
	auto f = QOpenGLVersionFunctionsFactory::get<QOpenGLFunctions_4_1_Core>(QOpenGLContext::currentContext());
	f->glActiveTexture(GL_TEXTURE0);
	f->glBindTexture(GL_TEXTURE_CUBE_MAP, this->id);
}

bool EnvironmentMap::load(unsigned int target, const std::string& filename) {
    if ( filename.empty() ) return false;

    QImage image(QString::fromStdString(filename));

    if ( image.isNull() ) {
		std::cerr << "[EnvironmentMap:load] Error: Could not load image:" << filename;
        return false;
    }

    QImage glImage = image.convertToFormat(QImage::Format_RGBA8888);
    int width = glImage.width();
    int height = glImage.height();
    const void* pixelData = glImage.constBits();

    auto f = QOpenGLVersionFunctionsFactory::get<QOpenGLFunctions_4_1_Core>(QOpenGLContext::currentContext());

	f->glBindTexture(GL_TEXTURE_CUBE_MAP, this->id);
    f->glTexImage2D(target, 0, GL_RGBA8, width, height, 0, GL_RGBA, GL_UNSIGNED_BYTE, pixelData);

    return true;
}

}
