#version 410 core

/* Map Uniforms */
uniform sampler2D albedoMap;      // Base color texture
uniform sampler2D normalMap;      // Tangent-space normal map
uniform sampler2D roughnessMap;   // Surface roughness (0=smooth, 1=rough)
uniform sampler2D metalnessMap;   // Metallic property (0=dielectric, 1=metal)
uniform samplerCube cubeMap;      // Environment map for IBL

/* Light and Camera Uniforms */
uniform vec3 lightPosition;      // World-space position of point light
uniform vec3 lightColor;         // RGB color of the light
uniform float lightIntensity;     // Light intensity multiplier
uniform float lightAmbient;       // Ambient light contribution scalar (Lambda - λ)
uniform vec3 cameraPosition;     // World-space camera position

/* Input from vertex shader */
in vec2 interp_textureCoord;    // UV coordinates
in vec3 interp_positionWorld;   // Fragment position in world space
in vec3 interp_normalWorld;     // Vertex normal in world space
in vec3 interp_tangentWorld;    // Tangent vector for normal mapping
in vec3 interp_bitangentWorld;  // Bitangent vector for normal mapping

out vec4 fragColor;

const float PI = 3.14159265359;

// --- BRDF Functions ---

// Normal Distribution Function (NDF): GGX/Trowbridge-Reitz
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
// k remapping for direct lighting: k = (r + 1)^2 / 8
float GeometrySchlickGGX(float NdotV, float roughness) {
    // Correctly match the k definition: k = (r + 1)^2 / 8.0
    float r = (roughness + 1.0);
    float k = (r * r) / 8.0; 
    return NdotV / (NdotV * (1.0 - k) + k);
}

// Smith's method
float GeometrySmith(vec3 N, vec3 V, vec3 L, float roughness) {
    float NdotV = max(dot(N, V), 0.0);
    float NdotL = max(dot(N, L), 0.0);
    // Note: The Smith function G(n, v, l, a) uses two calls to g(n, w, a)
    float ggx2 = GeometrySchlickGGX(NdotV, roughness);
    float ggx1 = GeometrySchlickGGX(NdotL, roughness);
    return ggx1 * ggx2;
}

// Fresnel Function: Schlick's approximation
vec3 FresnelSchlick(float cosTheta, vec3 F0) {
    // F(v, h, F0) = F0 + (1 - F0)(1 - v · h)^5 where v.h = cosTheta
    return F0 + (1.0 - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

void main() {
    // --- Material Sampling ---
    vec3 albedo = texture(albedoMap, interp_textureCoord).rgb;
    vec3 normalTangent = texture(normalMap, interp_textureCoord).xyz * 2.0 - 1.0;
    float roughness = texture(roughnessMap, interp_textureCoord).r;
    float metallic = texture(metalnessMap, interp_textureCoord).r;
	
    // Construct TBN matrix and transform normal
    vec3 T = normalize(interp_tangentWorld);
    vec3 B = normalize(interp_bitangentWorld);
    vec3 N = normalize(interp_normalWorld);
    // Re-orthogonalize B to ensure a perfect TBN frame (improves normal mapping quality)
    B = normalize(cross(N, T)); 
    mat3 TBN = mat3(T, B, N);
    N = normalize(TBN * normalTangent);

    // Calculate direction vectors
    vec3 V = normalize(cameraPosition - interp_positionWorld); // View direction
    vec3 L = normalize(lightPosition - interp_positionWorld);  // Light direction
    vec3 H = normalize(L + V);                                // Halfway vector
    vec3 R = reflect(-V, N);                                  // Reflection vector
    
    float NdotL = max(dot(N, L), 0.0);

    // --- PBR Parameters ---
    
    // Base reflectivity F0: 0.04 for dielectrics, albedo for metals
    vec3 F0 = vec3(0.04);
    F0 = mix(F0, albedo, metallic);
	
    // Cook-Torrance Specular BRDF Term (f_specular)
    float NDF = DistributionGGX(N, H, roughness);
    float G = GeometrySmith(N, V, L, roughness);
    // Fresnel is computed using dot(H, V) which is cos(theta) for F(v, h, F0)
    vec3 F = FresnelSchlick(max(dot(H, V), 0.0), F0); 
    
    vec3 numerator = NDF * G * F;
    float denominator = 4.0 * max(dot(N, V), 0.0) * NdotL + 0.0001;
    vec3 f_specular = numerator / denominator;
    
    // Energy Conservation (BRDF Coefficients)
    vec3 kS = F;                          // Specular coefficient
    vec3 kD = vec3(1.0) - kS;             // Diffuse coefficient
    kD *= 1.0 - metallic;                 // Metals have no diffuse component (kD = 0)
    
    // --- Direct Lighting (L_direct^0) ---
    
    float d = length(lightPosition - interp_positionWorld);
    // Use the exact attenuation form from the tutorial's equation (3) simplified: I / d^2 
    // We use 1 + d*d here as a simple approximation for the I/d^2 falloff (alpha)
    float attenuation = lightIntensity / (1.0 + d * d); 
    vec3 radiance = lightColor * attenuation;

    // L_direct^0 = (kD * albedo / PI + f_specular) * radiance * (N · L)
    vec3 Lo = (kD * albedo / PI + f_specular) * radiance * NdotL;

    // --- Simplified IBL (Ambient Lighting) ---
    
    // Ambient coefficients k_amb_s = F(n, v, F0) and k_amb_d = (1 - k_amb_s)(1 - metallic)
    // We use the same F0 and Fresnel calculation as above, but with NdotV for F(n, v, F0)
    vec3 F_amb = FresnelSchlick(max(dot(N, V), 0.0), F0);
    vec3 kS_amb = F_amb;
    vec3 kD_amb = (vec3(1.0) - kS_amb) * (1.0 - metallic);

    // 1. Diffuse IBL (Irradiance)
    // Sample highest mip level (most blurred) to approximate hemispherical integration
    float maxMipLevel = log2(float(textureSize(cubeMap, 0).x));
    // L_IBL_diffuse = k_amb_d * albedo * texturelod(cubeMap, N, maxMipLevel)
    vec3 env_diffuse = textureLod(cubeMap, N, maxMipLevel).rgb * albedo * kD_amb;

    // 2. Specular IBL (Reflections)
    // Perceptual roughness (square root for better mip distribution)
    float perceptualRoughness = sqrt(roughness);
    float specularMipLevel = perceptualRoughness * maxMipLevel;
    
    // Note: The tutorial mentions Espec and EIBL coefficients to compensate for simplified IBL.
    // We'll use a single constant multiplier here (SpecularIBLCompensation) to represent these, 
    // but this value may need tuning. Let's start with a value that makes metals pop.
    const float SpecularIBLCompensation = 4.0;
    
    // L_IBL_specular = k_amb_s * texturelod(cubeMap, R, m_spec) * metallic * Espec * EIBL
    // Note: The original tutorial formula for L_IBL_specular only includes the 'metallic' factor 
    // *outside* kS_amb. While odd, we include it here to approximate that metallic bias.
    vec3 env_specular = textureLod(cubeMap, R, specularMipLevel).rgb * kS_amb * (metallic * SpecularIBLCompensation);
    
    vec3 L_IBL = env_diffuse + env_specular;

    // --- Final Output ---
    // L_final = L_direct^0 + λ · L_IBL
    vec3 final_color = Lo + (lightAmbient * L_IBL);
    
    // Use tone mapping if colors exceed 1.0 (optional, but good practice for HDR input)
    final_color = final_color / (final_color + vec3(1.0));
    // Apply gamma correction (often 1/2.2) for sRGB output
    final_color = pow(final_color, vec3(1.0/2.2));

    fragColor = vec4(final_color, 1.0);
}