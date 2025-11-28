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
#include "Viewport.h"
#include <cmath>
#include <QTimer>
#include <QMouseEvent>
#include <QOpenGLVersionFunctionsFactory>
#include <QDir>

namespace graphics {

Viewport::Viewport(QWidget *parent) : QOpenGLWidget(parent) {
	this->setMouseTracking(true);

    this->camera = std::make_unique<MouseCameraf>(3.0f);
	this->plane = std::make_unique<Mesh>();
    this->sphere = std::make_unique<Mesh>();
    this->light = std::make_unique<Light>();
    this->environmentMap = std::make_unique<EnvironmentMap>();

    this->timer = new QTimer(this);
    this->timer->setInterval(16);
    connect(this->timer, &QTimer::timeout, this, &Viewport::onTimeout);
}

Viewport::~Viewport() {
	
}

void Viewport::onTimeout() {
    this->update();
}

void Viewport::initializeGL() {
    auto f = QOpenGLVersionFunctionsFactory::get<QOpenGLFunctions_4_1_Core>(QOpenGLContext::currentContext());
	f->initializeOpenGLFunctions();
	
    f->glClearColor(1.1f, 1.1f, 1.12f, 1.0f);
    f->glEnable(GL_DEPTH_TEST);

    // TEST to verify working directory and assets exists
    QString currentPath = QDir::currentPath();
    qDebug() << "DEBUG-TEST: Current working directory:" << currentPath;

    // Check for "assets" subdirectory
    QDir dir(currentPath);
    if ( dir.exists("assets") ) {
        qDebug() << "DEBUG-TEST: \"assets\" directory exists.";
    } else {
        qDebug() << "DEBUG-TEST: \"assets\" directory does NOT exist.";
    }



    // Ground plane
	this->plane = std::make_unique<Mesh>();
	this->plane->setPosition(0.0f, -1.0f, 0.0f);
	if ( !this->plane->load("assets/models/plane.obj") ) {
		std::cerr << "[Viewport:initializeGL] Error: Could not load plane." << std::endl;
		std::exit(1);
	}

	if ( !plane->loadShader("assets/shaders/PBRM.vert", "assets/shaders/PBRM.frag") ) {
		std::cerr << "[Viewport:initializeGL] Error: Could not load plane shader." << std::endl;
		std::exit(1);
	}

	plane->setAlbedoMap("assets/textures/grid_albedo.png");
	plane->setNormalMap("assets/textures/grid_normal.png");
	plane->setRoughnessMap("assets/textures/grid_roughness.png");
    plane->setMetalnessMap("assets/textures/grid_metallic.png");

    // Showcase sphere
    if ( !this->sphere->load("assets/models/sphere.obj") ) {
        std::cerr << "[Viewport:initializeGL] Error: Could not load mesh." << std::endl;
        std::exit(1);
    }

    if ( !this->sphere->loadShader("assets/shaders/PBRM.vert", "assets/shaders/PBRM.frag") ) {
        std::cerr << "[Viewport:initializeGL] Error: Could not load shader." << std::endl;
        std::exit(1);
    }

    sphere->setScale(2.0f);
    sphere->setAlbedoMap("assets/textures/texture_albedo.png");
    sphere->setNormalMap("assets/textures/texture_normal.png");
    sphere->setRoughnessMap("assets/textures/texture_roughness.png");
    sphere->setMetalnessMap("assets/textures/texture_metallic.png");

    light->position = Vector3f(3.0f, 1.0f, 0.0f);
	light->color = Color3f(1.0f, 1.0f, 1.0f);
	light->intensity = 20.0f;

    this->environmentMap->load("assets/images/beach");

    this->timer->start();
}

void Viewport::resizeGL(int width, int height) {
	auto f = QOpenGLVersionFunctionsFactory::get<QOpenGLFunctions_4_1_Core>(QOpenGLContext::currentContext());
    float aspect = width / static_cast<float>(height ? height : 1);
	f->glViewport(0, 0, width, height);
	this->camera->setPerspective(camera->getFOV(), aspect, camera->getNearPlane(), camera->getFarPlane());
}

void Viewport::paintGL() {
	auto f = QOpenGLVersionFunctionsFactory::get<QOpenGLFunctions_4_1_Core>(QOpenGLContext::currentContext());

	f->glClear(GL_COLOR_BUFFER_BIT | GL_DEPTH_BUFFER_BIT);

	Matrix4f viewMatrix = camera->getViewMatrix();
	Matrix4f projectionMatrix = camera->getProjectionMatrix();

    // Ground plane
	plane->beginRender();
	{
		Matrix4f modelMatrix = plane->getTransform().toMatrix();
		auto shader = plane->getShader();
        this->environmentMap->bind();
		shader->uniformMatrix("viewMatrix", viewMatrix);
		shader->uniformMatrix("modelMatrix", modelMatrix);
		shader->uniformMatrix("projectionMatrix", projectionMatrix);
		shader->uniformVector("lightPosition", light->position);
		shader->uniformColor("lightColor", light->color);
		shader->uniform1f("lightIntensity", light->intensity);
		shader->uniform1f("lightAmbient", light->ambient);
		shader->uniformVector("cameraPosition", camera->getEye());
	}
	plane->endRender();

    // Showcase sphere
    sphere->beginRender();
    {
        Matrix4f modelMatrix = sphere->getTransform().toMatrix();
        auto shader = sphere->getShader();
        this->environmentMap->bind();
        shader->uniformMatrix("viewMatrix", viewMatrix);
        shader->uniformMatrix("modelMatrix", modelMatrix);
        shader->uniformMatrix("projectionMatrix", projectionMatrix);
        shader->uniformVector("lightPosition", light->position);
        shader->uniformColor("lightColor", light->color);
        shader->uniform1f("lightIntensity", light->intensity);
        shader->uniform1f("lightAmbient", light->ambient);
        shader->uniformVector("cameraPosition", camera->getEye());
    }
    sphere->endRender();
}

void Viewport::mousePressEvent(QMouseEvent* e) {
	if ( e->button() == Qt::LeftButton ) this->camera->onMouseButton(LB_DOWN, e->position().x(), e->position().y());
	if ( e->button() == Qt::RightButton ) camera->onMouseButton(RB_DOWN, e->position().x(), e->position().y());
	this->update();
}

void Viewport::mouseReleaseEvent(QMouseEvent* e) {
	if ( e->button() == Qt::LeftButton ) this->camera->onMouseButton(LB_UP, e->position().x(), e->position().y());
	if ( e->button() == Qt::RightButton ) camera->onMouseButton(RB_UP, e->position().x(), e->position().y());
	this->update();
}

void Viewport::mouseMoveEvent(QMouseEvent* e) {
	this->camera->onMouseMove(e->position().x(), e->position().y());
	this->update();
}

}
