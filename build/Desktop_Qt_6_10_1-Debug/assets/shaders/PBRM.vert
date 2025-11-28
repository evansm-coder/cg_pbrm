#version 410 core

/* Vertex attributes */
layout(location = 0) in vec3 position; 
layout(location = 1) in vec3 normal; 
layout(location = 2) in vec4 tangent; 
layout(location = 3) in vec3 textureCoordinate; 
layout(location = 4) in vec3 color; 

/* Uniform variables */
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;

/* Light and Camera Uniforms */
uniform vec3 lightPosition;
uniform vec3 lightColor;
uniform float lightIntensity;
uniform float lightAmbient;
uniform vec3 cameraPosition;

/* Output to fragment shader */
out vec2 interp_textureCoord;
out vec3 interp_positionWorld;
out vec3 interp_normalWorld;
out vec3 interp_tangentWorld;
out vec3 interp_bitangentWorld;
out vec3 interp_ReflectDir;

void main(void) {
	// Transform position and TBN vectors to world space
	interp_positionWorld = vec3(modelMatrix * vec4(position, 1.0));
	mat3 N = mat3(transpose(inverse(modelMatrix)));
	interp_normalWorld = normalize(N * normal);
	interp_tangentWorld = normalize(N * tangent.xyz);
	interp_bitangentWorld = cross(interp_normalWorld, interp_tangentWorld) * tangent.w;
	interp_textureCoord = vec2(textureCoordinate);

	gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
