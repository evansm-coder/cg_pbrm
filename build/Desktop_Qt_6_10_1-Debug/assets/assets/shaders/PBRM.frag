#version 410 core

/* Map Uniforms */
uniform sampler2D albedoMap;      // Base color texture
uniform sampler2D normalMap;      // Tangent-space normal map
uniform sampler2D roughnessMap;   // Surface roughness (0=smooth, 1=rough)
uniform sampler2D metalnessMap;   // Metallic property (0=dielectric, 1=metal)
uniform samplerCube cubeMap;      // Environment map for IBL

/* Light and Camera Uniforms */
uniform vec3 lightPosition;       // World-space position of point light
uniform vec3 lightColor;          // RGB color of the light
uniform float lightIntensity;     // Light intensity multiplier
uniform float lightAmbient;       // Ambient light contribution scalar
uniform vec3 cameraPosition;      // World-space camera position

/* Input from vertex shader */
in vec2 interp_textureCoord;     // UV coordinates
in vec3 interp_positionWorld;    // Fragment position in world space
in vec3 interp_normalWorld;      // Vertex normal in world space
in vec3 interp_tangentWorld;     // Tangent vector for normal mapping
in vec3 interp_bitangentWorld;   // Bitangent vector for normal mapping

out vec4 fragColor;

const float PI = 3.14159265359;

// Normal Distribution Function (NDF): GGX/Trowbridge-Reitz
// Describes the distribution of microfacet normals
// Higher roughness = wider distribution of microfacets
float DistributionGGX(vec3 N, vec3 H, float roughness) {
    float a = roughness * roughness;
    float a2 = a * a;
    float NdotH = max(dot(N, H), 0.0);
    float NdotH2 = NdotH * NdotH;
    float denom = (NdotH2 * (a2 - 1.0) + 1.0);
    denom = PI * denom * denom;
    return a2 / denom;
}

// Geometry Function (G): Schlick-GGX approximation
// Models self-shadowing and masking of microfacets
// k remapping for direct lighting
float GeometrySchlickGGX(float NdotV, float roughness) {
    float r = (roughness + 1.0);
    float k = (r * r) / 8.0;
    return NdotV / (NdotV * (1.0 - k) + k);
}

// Smith's method: combines view and light direction obstruction
// Accounts for geometry occlusion from both directions
float GeometrySmith(vec3 N, vec3 V, vec3 L, float roughness) {
    float NdotV = max(dot(N, V), 0.0);
    float NdotL = max(dot(N, L), 0.0);
    float ggx2 = GeometrySchlickGGX(NdotV, roughness);
    float ggx1 = GeometrySchlickGGX(NdotL, roughness);
    return ggx1 * ggx2;
}

// Fresnel Function: Schlick's approximation
// Describes how much light is reflected vs refracted at surface
// F0 is the base reflectivity at normal incidence
vec3 FresnelSchlick(float cosTheta, vec3 F0) {
    return F0 + (1.0 - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

void main() {
    // Sample material properties from textures
    vec3 albedo = texture(albedoMap, interp_textureCoord).rgb;
    vec3 normalTangent = texture(normalMap, interp_textureCoord).xyz * 2.0 - 1.0;
    // These would typically be compressed into a multi-map: roughness, metallic, AO
    float roughness = texture(roughnessMap, interp_textureCoord).r;
    float metallic = texture(metalnessMap, interp_textureCoord).r;
	
    // Construct TBN matrix to transform normal from tangent space to world space
    vec3 T = normalize(interp_tangentWorld);
    vec3 B = normalize(interp_bitangentWorld);
    vec3 N = normalize(interp_normalWorld);
    mat3 TBN = mat3(T, B, N);
    N = normalize(TBN * normalTangent);

    // Calculate vectors needed for lighting calculations
    vec3 V = normalize(cameraPosition - interp_positionWorld); // View direction
    vec3 L = normalize(lightPosition - interp_positionWorld);  // Light direction
    vec3 H = normalize(L + V);                                 // Halfway vector (for specular)
    vec3 R = reflect(-V, N);                                   // Reflection vector (for IBL)
    
    // --- PBR Direct Lighting (Cook-Torrance BRDF) ---
    
    // Base reflectivity: 0.04 for dielectrics, albedo for metals
    // Dielectrics reflect ~4% at normal incidence, metals reflect their color
    vec3 F0 = vec3(0.04);
    F0 = mix(F0, albedo, metallic);
	
    // Cook-Torrance specular BRDF: (D * G * F) / (4 * NdotV * NdotL)
    float NDF = DistributionGGX(N, H, roughness);       // D: Normal Distribution
    float G = GeometrySmith(N, V, L, roughness);        // G: Geometry occlusion
    vec3 F = FresnelSchlick(max(dot(H, V), 0.0), F0);   // F: Fresnel reflection
    vec3 numerator = NDF * G * F;
    float denominator = 4.0 * max(dot(N, V), 0.0) * max(dot(N, L), 0.0) + 0.0001;
    vec3 specular = numerator / denominator;
    
    // Energy conservation: reflected light (kS) + refracted light (kD) = 1
    vec3 kS = F;              // Specular contribution
    vec3 kD = vec3(1.0) - kS; // Diffuse contribution
    kD *= 1.0 - metallic;     // Metals have no diffuse component
    
    // Calculate outgoing radiance for direct lighting
    float NdotL = max(dot(N, L), 0.0);
    float d = length(lightPosition - interp_positionWorld);
    float attenuation = lightIntensity / (1.0 + d * d);  // Inverse square falloff
    vec3 radiance = lightColor * attenuation;
    // Lambertian diffuse + Cook-Torrance specular
    vec3 Lo = (kD * albedo / PI + specular) * radiance * NdotL;

    // --- Simplified IBL (Image-Based Lighting) ---
    // Note: This is a simplified approach without split-sum approximation, 
    // prefiltered environment maps, or BRDF integration LUT
	
    vec3 F_amb = FresnelSchlick(max(dot(N, V), 0.0), F0);
    vec3 kS_amb = F_amb;
    vec3 kD_amb = (vec3(1.0) - kS_amb) * (1.0 - metallic);

    // Approximate diffuse irradiance by sampling highest mip level (most blurred)
    float maxMipLevel = log2(float(textureSize(cubeMap, 0).x));
    vec3 env_diffuse = textureLod(cubeMap, N, maxMipLevel).rgb * albedo * kD_amb;

    // Approximate specular by sampling mip level based on roughness
    float perceptualRoughness = sqrt(roughness);
    float specularMipLevel = perceptualRoughness * maxMipLevel;

    // Additional adjustments for simplified IBL specular
    float specularStrength = 1.0 - smoothstep(0.0, 1.0, roughness);
    float specularIBLIntensity = 4.5;
    vec3 env_specular = textureLod(cubeMap, R, specularMipLevel).rgb * kS_amb * (metallic*specularIBLIntensity) * specularStrength;
    vec3 ambient = env_diffuse + env_specular;

    // Combine direct lighting with ambient IBL contribution
    fragColor = vec4(Lo + (lightAmbient * ambient), 1.0);
}
