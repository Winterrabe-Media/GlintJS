#version 300 es
precision highp float;

uniform float uTime;
uniform float uPulse;
uniform vec2 uMouse;
uniform vec3 uResolution;
uniform vec2 uPulsePos;
uniform vec2 uScale;

uniform vec2 uTrailResolution;
uniform sampler2D uTrail;

out vec4 outColor;


vec3 palette(float t) {
    vec3 a = vec3(0.5, 0.5, 0.5);
    vec3 b = vec3(1.5, 0.5, 0.5);
    vec3 c = vec3(1.0, 1.0, 1.0);
    vec3 d = vec3(0.263, 0.116, 0.557);

    return a + b * cos(6.28318 * (c*t+d));
}

void main() {
   
    vec2 fragCoord = gl_FragCoord.xy / uScale.xy;
    vec2 uv = (fragCoord / uResolution.xy - .5) * 2.;
    float aspect = uResolution.x / uResolution.y;
    uv.x *= aspect;

    vec2 mouse = (uMouse.xy / uScale.xy / uResolution.xy - .5) * 2.;
    mouse.x *= aspect;

    float gridSize = 16.;

    
    float flowStrength = 0.05;
    vec2 flow = texture(uTrail, (uv / vec2(aspect, 1.) * .5 + .5) * uScale).ba * flowStrength;

    uv -= flow;

    vec2 grid = uv * gridSize;
    vec2 cellIndex = floor(grid);
    vec2 cellPosition = fract(grid);

    cellPosition += flow;

    float edgeThinness = 32.;
    vec2 edgesBL = clamp(1. - cellPosition.xy * edgeThinness, 0., 1.);
    vec2 edgesTR = clamp(1. - (1. - cellPosition.xy) * edgeThinness, 0., 1.);
    float edgeMask = min(edgesBL.x + edgesBL.y + edgesTR.x + edgesTR.y, 1.);
   
   
    vec3 gridColor = vec3(111., 124., 255.) / 255.;
    vec3 col = gridColor * edgeMask;


    // The trail texture is smooth; sampling it at the cell center pixelates it to the grid.
    // Inverse of the uv setup above: cell center in uv space -> 0..1 across the canvas
    vec2 cellCenter = (cellIndex + .5) / gridSize;
    vec2 trailUv = (cellCenter / vec2(aspect, 1.) * .5 + .5) * uScale;
    float t = texture(uTrail, trailUv).r;
    //t= 1. - step(t, 0.);

    float cellId = cellIndex.x + cellIndex.y;
    vec3 paletteCol = palette(cellId / 4.);
    col = mix(col, paletteCol, t);


    outColor = vec4(col.xyz, 1.0);
}
