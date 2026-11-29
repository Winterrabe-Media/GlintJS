
![img](https://github.com/Winterrabe-Media/GlintJS/blob/main/src/assets/images/logo.svg)
# GlintJS

## Attach interactive GLSL fragment shaders to any HTML element with a few lines of code.

### [Live Demo](https://glintjs.winterrabe.net/)
### [Source Code](https://github.com/Winterrabe-Media/GlintJS)

## Features

- **Mouse tracking** — shader receives live cursor position
- **Click pulse** — animated ripple effect on click with easing control
- **Custom uniforms** — pass any value from JavaScript directly into your shader
- **Textures** — sample images in your shader, with the image size available for cover/contain fits
- **Pointer trails** — a fading trail of the cursor as a texture, including a flow map of its movement
- **Element backgrounds** — attach to any element, not just full-page canvases
- **Auto-pause** — rendering stops when the canvas scrolls out of view
- **Scale modifier** — adjust the shader coordinate space independently of canvas size
- **WebGL 1 & 2** — run GLSL ES 1.00 or 3.00 shaders, with optional automatic context selection
- **Responsive** — works on any screen size

## Why GlintJS?

GlintJS focuses on one thing:

Attach interactive GLSL fragment shaders to any HTML element with minimal setup:
- No scene graph
- No cameras
- No meshes
- No Three.js

## Examples

![Example images](https://github.com/Winterrabe-Media/GlintJS/blob/main/src/assets/images/example%20shaders.png)

## Installation

```bash
npm install @winterrabe/glintjs
```

Or via CDN (no build step required):

```html
<script src="https://cdn.jsdelivr.net/npm/@winterrabe/glintjs/dist/glint-canvas.global.js"></script>
```

## Quick Start

```typescript
import { GlintCanvas } from "glintjs";
import myShader from "./my-shader.glsl";

const canvas = new GlintCanvas({
  element: document.querySelector("#glcanvas"),
  fragmentSource: myShader,// string
});

canvas.startRender();
```

### As an element background

```typescript
const canvas = new GlintCanvas({
  element: document.querySelector("#glcanvas"),
  targetElement: document.querySelector("#my-card"),
  fragmentSource: myShader,// string
});

canvas.startRender();
```

When `targetElement` is provided, GlintJS automatically positions the canvas behind the element's content and attaches mouse event listeners to it.

## Built-in Uniforms

These uniforms are available in every shader automatically:

| Uniform | Type | Description |
|---|---|---|
| `uTime` | `float` | Elapsed time in seconds |
| `uResolution` | `vec3` | Canvas dimensions (x, y, 1.0) |
| `uMouse` | `vec2` | Mouse position in canvas pixels |
| `uPulse` | `float` | Pulse animation value (0.0 – 1.0) |
| `uPulsePos` | `vec2` | Canvas position of the last click |
| `uScale` | `vec2` | Scale modifier (default: 1.0, 1.0) |

### Minimal fragment shader

```glsl
precision highp float;

uniform float uTime;
uniform float uPulse;
uniform vec2 uMouse;
uniform vec3 uResolution;
uniform vec2 uPulsePos;
uniform vec2 uScale;

void main() {
   
    vec2 fragCoord = gl_FragCoord.xy / uScale.xy;
    vec2 uv = (fragCoord.xy / uResolution.xy -.5) * 2.;
    float aspect = uResolution.x / uResolution.y;
    uv.x *= aspect;

    vec2 mouseTarget = uMouse.xy / uScale.xy;
    vec2 mouse = (mouseTarget / uResolution.xy - .5) * 2.;
    mouse.x *= aspect;

    gl_FragColor = vec4(uv.xy, 0.0, 1.0);
}

```

## Options

```typescript
interface ICanvasOptions {
  /** Canvas element to render on */
  element: HTMLCanvasElement;
  /** Element to use as background target */
  targetElement?: HTMLElement;
  /**Default is 60. */
  fps?: number
  /**Default is 30. */
  mobileFps?: number
  /** Max device pixel ratio. Default: 2 */
  maxPixelRatio?: number
  /** GLSL fragment shader source */
  fragmentSource?: string;
  /** WebGL context version. "auto" tries webgl2 first and falls back to webgl.
   * Has to be "webgl2" or "auto" for `#version 300 es` fragment shaders.
   * Default is "webgl" */
  webglVersion?: WebGLVersion;
  /** Speed of the click pulse animation (default: 1) */
  pulseSpeed?: number;
  /** Additional custom uniforms */
  uniforms?: Uniform[];
  /** Images to sample in the fragment shader */
  textures?: TextureOptions[];
  /** Fading pointer trail as a texture, see "Trails" */
  trail?: TrailOptions;
  /** Scale the shader coordinate space (default: Vector2(1, 1)) */
  scaleModifier?: Vector2;
  /** z-index applied to the canvas. Default is -1 */
  zIndex?: number;
  /** Override the pulse easing function */
  pulseEasingOverride?: (x: number) => number;
  /** Called every frame before rendering.
   * `time` is seconds since rendering started, `delta` seconds since the last frame. */
  onUpdate?: (canvas: GlintCanvas, time: number, delta: number) => void;

  onHover?: (canvas: GlintCanvas) => void;
  onPause?: (canvas: GlintCanvas) => void;
  onUnpause?: (canvas: GlintCanvas) => void;
}
```

## Custom Uniforms

Pass additional values from TypeScript into your shader:

```typescript
const canvas = new GlintCanvas({
  element: document.querySelector("#glcanvas"),
  fragmentSource: myShader,
  uniforms: [
    { name: "uBrightness", value: 0.8 },
    { name: "uOffset", value: new Vector2(0.5, 0.25) },
  ],
});
```

Update them at runtime:

```typescript
canvas.additionalUniforms.find(u => u.name === "uBrightness").value = 1.0;
```

Or use `onUpdate` for per-frame changes:

```typescript
const canvas = new GlintCanvas({
  element: document.querySelector("#glcanvas"),
  fragmentSource: myShader,
  uniforms: [{ name: "uBrightness", value: 0.0 }],
  onUpdate: (c, time, delta)  => {
    c.additionalUniforms[0].value = Math.sin(time / 1000);
  },
});
```

## Textures

Pass images into your shader as `sampler2D` uniforms:

```typescript
const canvas = new GlintCanvas({
  element: document.querySelector("#glcanvas"),
  fragmentSource: myShader,
  textures: [
    { name: "uTexture", src: "/images/photo.jpg" },
  ],
});
```

```glsl
uniform sampler2D uTexture;
uniform vec2 uTextureResolution; // image size in pixels

void main() {
    vec2 uv = gl_FragCoord.xy / uResolution.xy;
    gl_FragColor = texture2D(uTexture, uv); // GLSL ES 3.00: texture(uTexture, uv)
}
```

For every texture, GlintJS also sets `<name>Resolution` (`vec2`) to the image size in pixels once the image has loaded. Use it to fit the image like CSS `background-size: cover`:

```glsl
vec2 coverUv(vec2 uv, vec2 canvasRes, vec2 texRes) {
    float canvasAspect = canvasRes.x / canvasRes.y;
    float texAspect = texRes.x / texRes.y;
    vec2 scale = canvasAspect > texAspect
        ? vec2(1., texAspect / canvasAspect)
        : vec2(canvasAspect / texAspect, 1.);
    return (uv - .5) * scale + .5;
}

// gl_FragColor = texture2D(uTexture, coverUv(uv, uResolution.xy, uTextureResolution));
```

Until the image has loaded, the sampler returns transparent black.

### Texture options

```typescript
interface TextureOptions {
  /** Name of the sampler2D uniform */
  name: string;
  /** Image URL, or an image source that is already available
   * (HTMLImageElement, HTMLCanvasElement, ImageBitmap, ImageData, ...) */
  src: string | TexImageSource;
  /** "clamp" (default), "repeat" or "mirror" */
  wrap?: TextureWrap;
  /** "linear" (default) or "nearest" */
  filter?: TextureFilter;
  /** Flip vertically on upload so v = 0 is the bottom edge, matching gl_FragCoord. Default: true */
  flipY?: boolean;
  /** CORS mode for URL sources. Default: "anonymous" */
  crossOrigin?: "anonymous" | "use-credentials";
}
```

Notes:

* Images from another origin need CORS headers (`Access-Control-Allow-Origin`) on the image server. Without them the browser refuses to upload the image to WebGL.
* WebGL 1 supports `"repeat"` and `"mirror"` only for power-of-two image sizes (256, 512, 1024, ...). Other sizes fall back to `"clamp"` with a console warning. Use `webglVersion: "webgl2"` or `"auto"` to lift that restriction.
* Textures count against the device's texture unit limit (at least 8 per shader).

## Trails

With `trail` set, GlintJS paints the path of the pointer into a texture and lets it fade out over time. Your shader reads that texture like any other `sampler2D`. Use it for glowing cursor trails, grids that light up, or image distortion that follows the mouse.

```typescript
const canvas = new GlintCanvas({
  element: document.querySelector("#glcanvas"),
  fragmentSource: myShader,
  trail: { fade: 1.5, radius: 50 },
});
```

```glsl
uniform sampler2D uTrail;
uniform vec2 uTrailResolution; // trail texture size in texels

void main() {
    vec2 st = gl_FragCoord.xy / uResolution.xy;
    float trail = texture2D(uTrail, st).r; // GLSL ES 3.00: texture(uTrail, st)
    gl_FragColor = vec4(vec3(trail), 1.);
}
```

### How it works

Every frame GlintJS renders an extra pass before your shader: it takes the trail texture of the previous frame, fades it, and paints the pointer movement since the last frame on top with a soft round brush. The movement is drawn as a curve through the last pointer positions, so fast strokes stay round instead of turning into a polygon.

The texture is smooth (linear filtering) and covers the whole canvas. By default it has a quarter of the canvas resolution and follows the canvas size. Resizing the canvas clears the trail, and so does scrolling the canvas out of view.

### Channels

| Channel | Content |
|---|---|
| `.r` | Trail intensity, 0.0 – 1.0. 1.0 under the pointer, fading to 0.0 |
| `.ba` | Flow map: the pointer velocity that was painted at this spot, as a signed `vec2` |
| `.g` | Internal, do not use |

### Sampling

The trail texture spans the canvas from 0 to 1, with the origin at the bottom left like `gl_FragCoord`:

```glsl
vec2 st = gl_FragCoord.xy / uResolution.xy;
float trail = texture2D(uTrail, st).r;
```

Do not sample it with the centered, aspect-corrected `uv` of the minimal fragment shader. That `uv` runs from -1 to 1, a texture lookup needs 0 to 1. Convert it back first:

```glsl
vec2 st = (uv / vec2(aspect, 1.) * .5 + .5) * uScale;
```

The trail is always smooth. Effects like pixelation are done in your shader by choosing where to sample. For a grid, sample once at the center of each cell, and the whole cell gets one value:

```glsl
float gridSize = 10.;
vec2 cellIndex = floor(uv * gridSize);

vec2 cellCenter = (cellIndex + .5) / gridSize;
vec2 st = (cellCenter / vec2(aspect, 1.) * .5 + .5) * uScale;
float trail = texture2D(uTrail, st).r;
```

### Flow map

`.ba` holds the direction and speed of the pointer where it passed. It is painted with the same brush and fades with the same `fade` as the trail.

```glsl
vec2 flow = texture2D(uTrail, st).ba;
```

* The values are signed: x is negative for movement to the left, y is negative for movement downwards. At rest the flow is exactly `vec2(0.)`.
* The length is the speed, not normalized. 1.0 equals one canvas height per second, faster movement is capped at 1.0. Towards the edge of the brush and while fading the length gets smaller.
* A pointer that rests or moves very slowly does not overwrite the flow that is already there.

The typical use is to shift a texture lookup by the flow, which drags the image along with the pointer:

```glsl
vec2 flow = texture2D(uTrail, st).ba;
vec3 color = texture2D(uTexture, st - flow * .1).rgb;
```

If you only need the direction, normalize it yourself and guard against the zero vector:

```glsl
float strength = length(flow);
vec2 direction = strength > 1e-4 ? flow / strength : vec2(0.);
```

To look at the flow map while debugging, shift it into the visible range, since negative colors are black on screen:

```glsl
gl_FragColor = vec4(flow * .5 + .5, 0., 1.);
```

### Trail options

```typescript
interface TrailOptions {
  /** Name of the sampler2D uniform. Default: "uTrail".
   * The texture size is set as `<name>Resolution` (vec2) */
  name?: string;
  /** Texture size relative to the canvas. Default: 0.25 */
  scale?: number;
  /** Fixed texture size in texels instead of `scale` */
  size?: Vector2;
  /** Fade-out per second. 2 means the trail lives for about 0.5 s. Default: 2 */
  fade?: number;
  /** Brush radius in CSS pixels, falling off softly towards its edge. Default: 40 */
  radius?: number;
  /** Skip the trail on mobile devices. Default: true */
  disableOnMobile?: boolean;
}
```

Notes:

* `fade` is the amount subtracted per second, so the lifetime is about `1 / fade` seconds. `0` never fades. Values above the frame rate (60 by default) all look the same: the trail is gone after a single frame.
* With a fixed `size` whose aspect ratio differs from the canvas, the brush gets slightly oval. `scale` does not have that problem.
* The trail is disabled on mobile devices by default. Swiping scrolls the page, so the browser stops reporting pointer movement and no real trail forms. Set `disableOnMobile: false` to render it anyway.
* The flow map needs a float render target (`EXT_color_buffer_float` or `EXT_color_buffer_half_float` on WebGL 2, `OES_texture_half_float` on WebGL 1). Where the device has none, the trail falls back to an 8-bit texture: `.r` works as usual, `.ba` stays zero and a warning is logged.
* The trail uses one texture unit in addition to your `textures`.

## API

### `startRender()`

Starts the render loop.

```typescript
canvas.startRender();
```

### `pause()` / `unpause()`

Manually pause or resume rendering.

### `destroy()`

Removes all event listeners and cleans up WebGL resources.

### `setCustomUniform(uniform: Uniform)`

Update a single uniform manually outside of `onUpdate`.

### `version`

Read-only. The WebGL version of the active context — `"webgl"`, `"webgl2"`, or `null`.

```typescript
console.log(canvas.version); // "webgl2"
```

Because GlintJS initializes lazily once the canvas approaches the viewport, this is `null` until then, and `null` again after `destroy()`.

## Plain JS (no bundler)

```html
<canvas id="glcanvas"></canvas>
<div id="target">Hover me</div>

<script src="https://cdn.jsdelivr.net/npm/@winterrabe/glintjs/dist/glint-canvas.global.js"></script>
<script>
  const { GlintCanvas, Vector2 } = GlintCanvas;

  const shader = `
        precision highp float;

        uniform float uTime;
        uniform float uPulse;
        uniform vec2 uMouse;
        uniform vec3 uResolution;
        uniform vec2 uPulsePos;
        uniform vec2 uScale;

        void main() {
        
            vec2 fragCoord = gl_FragCoord.xy / uScale.xy;
            vec2 uv = (fragCoord.xy / uResolution.xy -.5) * 2.;
            float aspect = uResolution.x / uResolution.y;
            uv.x *= aspect;
            
            vec2 mouseTarget = uMouse.xy / uScale.xy;
            vec2 mouse = (mouseTarget / uResolution.xy - .5) * 2.;
            mouse.x *= aspect;

            gl_FragColor = vec4(uv.xy, 0.0, 1.0);
        }
  `;

  const canvas = new GlintCanvas({
    element: document.querySelector("#glcanvas"),
    targetElement: document.querySelector("#target"),
    fragmentSource: shader,
  });

  canvas.startRender();
</script>
```

## Limitations

### Browser WebGL context limits

GlintJS creates a WebGL context for each active `GlintCanvas` instance. Modern browsers limit the number of active WebGL contexts per page or browser process to protect GPU memory and overall system stability.

If too many WebGL contexts are active at the same time, the browser may automatically lose older contexts. This can result in warnings such as:

```txt
Too many active WebGL contexts. Oldest context will be lost.
```

The exact limit depends on the browser, device, operating system, graphics driver, and available GPU resources. Mobile browsers and low-power devices may reach this limit earlier than desktop browsers.

GlintJS includes lazy initialization and cleanup mechanisms to reduce the number of active WebGL contexts. Still, for best results:

* Avoid running a large number of `GlintCanvas` instances at the same time.
* Prefer decorative shader effects only where they add visible value.
* Use lower FPS values for background or subtle effects.
* Use reduced settings on mobile devices.
* Destroy unused instances when they are no longer needed.
* Consider using one shared or persistent background effect instead of many independent effects.

For pages with many shader-enhanced elements, it is recommended to initialize effects only when they are near the viewport and release inactive contexts when they are no longer visible.
