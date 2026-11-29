
import defaultShader from "./assets/shaders/default-shader.glsl";

export class Vector2 {
    constructor(public x: number, public y: number) { }

    public magnitude(): number {
        return Math.sqrt(this.x * this.x + this.y * this.y);
    }

    public toNormalized(): Vector2 {
        const len = this.magnitude();
        return new Vector2(this.x / len, this.y / len);
    }

    public isOutOfBounds(): boolean {
        return this.x === -9999 && this.y === -9999;
    }

    public moveOutofBounds(): void {
        this.x = -9999;
        this.y = -9999;
    }

    public static from(vec2: Vector2): Vector2 {
        return new Vector2(vec2.x, vec2.y);
    }
}

interface ProgramInfo {
    program: WebGLProgram
    attribLocations: {
        vertexPosition: number
    },
    uniformLocations: {
        scale: WebGLUniformLocation
        resolution: WebGLUniformLocation
        time: WebGLUniformLocation
        mouse: WebGLUniformLocation
        pulse: WebGLUniformLocation
        pulsePos: WebGLUniformLocation
    }
}

export type Uniform = {
    name: string
    value: number | boolean | Vector2
}

export interface TrailOptions {
    /** Name of the `uniform sampler2D` in the fragment shader. Default "uTrail".
     *  The texture size is also provided as `uniform vec2 <name>Resolution`.
     *
     *  Channels: `.r` is the trail (0..1). `.ba` is a flow map, the pointer velocity
     *  that was painted there, signed and ready to use: `texture(uTrail, st).ba`
     *  (length 1 = one canvas height per second). `.g` is internal.
     *
     *  The flow map needs a float render target. Where the device has none, the trail
     *  falls back to 8 bit and `.ba` stays zero. */
    name?: string
    /** Texture size relative to the canvas. Default 0.25. The texture is smooth
     *  (linear filtering, soft brush) and spans the whole canvas in 0..1, so sample it
     *  with `gl_FragCoord.xy / uResolution.xy`. Pixelating and the like is up to the
     *  shader, e.g. by sampling at the center of a grid cell. */
    scale?: number
    /** Fixed texture size in texels instead of `scale`. */
    size?: Vector2
    /** Fade-out per second (2 = the trail lives for about 0.5 s). Default 2 */
    fade?: number
    /** Brush radius in CSS pixels, falling off softly towards its edge. Default 40 */
    radius?: number
    /** Skip the trail on mobile devices. Default: true */
    disableOnMobile?: boolean
}

/** Texture format of the trail pass */
interface TrailFormat {
    internalFormat: number
    type: number
    /** Float targets store signed values, which the flow map needs */
    float: boolean
}

interface TrailPass {
    name: string
    width: number
    height: number
    fade: number
    radius: number
    /** Texture size relative to the canvas, null for a fixed size */
    scale: number | null
    format: TrailFormat
    program: WebGLProgram
    vertexShader: WebGLShader
    fragmentShader: WebGLShader
    textures: [WebGLTexture, WebGLTexture]
    fbos: [WebGLFramebuffer, WebGLFramebuffer]
    /** Index of the texture written last (the one the main pass reads) */
    read: number
    unit: number
    uniforms: {
        prev: WebGLUniformLocation
        resolution: WebGLUniformLocation
        scale: WebGLUniformLocation
        mouse: WebGLUniformLocation
        mouseOld: WebGLUniformLocation
        mouseOlder: WebGLUniformLocation
        velocity: WebGLUniformLocation
        flowEnabled: WebGLUniformLocation
        fade: WebGLUniformLocation
        radius: WebGLUniformLocation
    }
    /** Locations in the main program */
    samplerLocation: WebGLUniformLocation | null
    resolutionLocation: WebGLUniformLocation | null
}

/** WebGL context version. `"auto"` prefers WebGL 2 and falls back to WebGL 1. */
export type WebGLVersion = "webgl" | "webgl2" | "auto";

/** Wrap mode for texture coordinates outside the 0..1 range. */
export type TextureWrap = "clamp" | "repeat" | "mirror";

/** Sampling filter. `"linear"` blends between texels, `"nearest"` keeps hard pixel edges. */
export type TextureFilter = "linear" | "nearest";

export interface TextureOptions {
    /** Name of the `uniform sampler2D` in the fragment shader.
     * The image size in pixels is passed alongside it as `uniform vec2 <name>Resolution`.
     */
    name: string
    /** Image URL, or an image source that is already available
     * (HTMLImageElement, HTMLCanvasElement, ImageBitmap, ImageData, ...).
     */
    src: string | TexImageSource
    /** Default is `"clamp"`.
     * WebGL 1 supports `"repeat"` and `"mirror"` only for power-of-two image sizes
     * and falls back to `"clamp"` otherwise.
     */
    wrap?: TextureWrap
    /** Default is `"linear"`. */
    filter?: TextureFilter
    /** Flip the image vertically on upload so that `v = 0` samples the bottom edge
     * of the image, matching `gl_FragCoord`. Default is `true`.
     */
    flipY?: boolean
    /** CORS mode for images loaded from a URL. Default is `"anonymous"`.
     * Cross-origin images need CORS headers either way: a tainted image can not be
     * uploaded to WebGL.
     */
    crossOrigin?: "anonymous" | "use-credentials"
}

/** A texture bound to one texture unit of the active context. */
interface TextureSlot {
    options: TextureOptions
    unit: number
    /** `null` once the slot has been released by deactivate() */
    texture: WebGLTexture | null
    samplerLocation: WebGLUniformLocation | null
    resolutionLocation: WebGLUniformLocation | null
    width: number
    height: number
}

export interface ICanvasOptions {
    /** Canvas element to render on */
    element: HTMLCanvasElement
    /** Element to use as background target */
    targetElement?: HTMLElement
    /**Default is 60. */
    fps?: number
    /**Default is 30. */
    mobileFps?: number
    /** Max device pixel ratio. Default: 2 */
    maxPixelRatio?: number
    /** GLSL fragment shader source */
    fragmentSource?: string
    /** WebGL context version. `"auto"` tries webgl2 first and falls back to webgl.
     * Has to be `"webgl2"` or `"auto"` for `#version 300 es` fragment shaders.
     * Default is `"webgl"`.
     */
    webglVersion?: WebGLVersion
    /** Speed of the pointerdown pulse animation (default: 1) */
    pulseSpeed?: number
    /** Additional custom uniforms */
    uniforms?: Uniform[],
    /** Images to sample in the fragment shader. See {@link TextureOptions}. */
    textures?: TextureOptions[],
    /** Scale the shader coordinate space (default: Vector2(1, 1)) */
    scaleModifier?: Vector2,
    /** Default is -1 */
    zIndex?: number,
    /** Optional ping-pong trail pass. See {@link TrailOptions}. */
    trail?: TrailOptions,
    /** Override the pulse easing function. Default is `easeInOutQuart`.
     * See https://easings.net for more.
     */
    pulseEasingOverride?: (x: number) => number,
    /**
     * Called every frame just before rendering
     * @param {GlintCanvas} canvas Current GlitCanvas instance
     * @param {number} time Total time passed since rendering started
     * @param {number} delta Time between current and last frame in ms
     * @returns 
     */
    onUpdate?: (canvas: GlintCanvas, time: number, delta: number) => void
    onHover?: (canvas: GlintCanvas) => void
    onPause?: (canvas: GlintCanvas) => void
    onUnpause?: (canvas: GlintCanvas) => void
}

export class GlintCanvas {

    private canvas: HTMLCanvasElement = null;
    private targetElement: HTMLElement = null;
    private gl: WebGLRenderingContext | WebGL2RenderingContext = null;
    private fragmentShader: WebGLShader = null;
    private vertexShader: WebGLShader = null;
    private programInfo: ProgramInfo | null = null;
    private startTime: number = performance.now();
    private fragmentSource: string = null;

    private isInitialized: boolean = false;
    private renderRequested: boolean = false;
    private isRendering: boolean = false;
    private isDestroyed: boolean = false;
    private doPause: boolean = false;
    private doPulse: boolean = false;
    private doPulseGrow: boolean = true;

    private clickTimer = 0.0;
    private pulseSpeed = 1.0;

    private mousePosition = new Vector2(-9999, -9999);
    private trailPass: TrailPass | null = null;
    /** Empty texture bound to the trail sampler while the trail is disabled, so the
     *  shader reads "no trail, no flow" instead of whatever sits on texture unit 0. */
    private trailPlaceholder: {
        texture: WebGLTexture
        unit: number
        samplerLocation: WebGLUniformLocation | null
        resolutionLocation: WebGLUniformLocation | null
    } | null = null;
    private mousePrev = new Vector2(-9999, -9999);
    private mousePrevPrev = new Vector2(-9999, -9999);
    /**
     * Viewport position of the pointer, shared by all instances. There is only one
     * physical pointer, and every instance needs to know where it is even while it is
     * outside its own bounds. Null until the first pointer event of the page, and
     * again once the pointer leaves the document.
     */
    private static pointerClient: Vector2 = null;
    private static pointerTrackerRefs: number = 0;
    /** Whether this instance currently holds a reference on the shared tracker */
    private pointerTracked: boolean = false;
    private clickPosition = new Vector2(-9999, -9999);
    private options: ICanvasOptions = null;
    private scale: Vector2 = null;
    private zIndex: number = -1;
    /** Cached canvas bounding client rect */
    private domRectCache: DOMRect = null;
    private pulseEasing: (x: number) => number = undefined;

    public additionalUniforms: Uniform[] = [];

    private animationFrameId: number | null = null;
    private positionBuffer: WebGLBuffer | null = null;

    private resizeObserver: ResizeObserver = null;
    private intersectionObserver: IntersectionObserver | null = null;
    private maxFps: number = 60;
    private maxDpr: number = 2;
    private webglVersion: WebGLVersion = null;
    private activeVersion: "webgl" | "webgl2" = null;
    private isMobile: boolean = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

    /** Textures of the active context, index = texture unit */
    private textures: TextureSlot[] = [];
    /** Decoded images by URL. Kept across deactivate/init cycles so a re-init only
     * re-uploads instead of downloading and decoding again. */
    private readonly imageCache = new Map<string, HTMLImageElement>();

    constructor(options: ICanvasOptions) {
        this.options = options;
        this.canvas = options.element;
        this.webglVersion = options.webglVersion ?? "webgl";
        this.targetElement = this.options.targetElement ?? null;

        const observedElement = this.targetElement ?? this.canvas;
        if (observedElement === document.body) {
            this.init();
            this.startLoop();
            return;
        }

        this.intersectionObserver = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting) {
                this.init();
                if (this.renderRequested) {
                    this.startLoop();
                }
                return;
            }

            this.deactivate();
        }, { rootMargin: "100px" });

        this.intersectionObserver.observe(observedElement);
    }

    private static readonly trackPointer = (e: PointerEvent): void => {
        GlintCanvas.pointerClient = new Vector2(e.clientX, e.clientY);
    }

    private static readonly clearPointer = (): void => {
        GlintCanvas.pointerClient = null;
    }

    private attachPointerTracker(): void {
        if (this.pointerTracked) return;
        this.pointerTracked = true;

        if (GlintCanvas.pointerTrackerRefs++ > 0) return;

        window.addEventListener("pointermove", GlintCanvas.trackPointer, { passive: true, capture: true });
        window.addEventListener("pointerdown", GlintCanvas.trackPointer, { passive: true, capture: true });
        document.addEventListener("pointerleave", GlintCanvas.clearPointer);
    }

    private detachPointerTracker(): void {
        if (!this.pointerTracked) return;
        this.pointerTracked = false;

        if (--GlintCanvas.pointerTrackerRefs > 0) return;

        window.removeEventListener("pointermove", GlintCanvas.trackPointer, { capture: true });
        window.removeEventListener("pointerdown", GlintCanvas.trackPointer, { capture: true });
        document.removeEventListener("pointerleave", GlintCanvas.clearPointer);
    }

    /** WebGL version of the active context, or `null` while not initialized. */
    public get version(): "webgl" | "webgl2" | null {
        return this.activeVersion;
    }

    private createContext(): WebGLRenderingContext | WebGL2RenderingContext | null {
        const candidates: ("webgl" | "webgl2")[] = this.webglVersion === "auto"
            ? ["webgl2", "webgl"]
            : [this.webglVersion];

        for (const version of candidates) {
            const context = this.canvas.getContext(version) as WebGLRenderingContext | WebGL2RenderingContext | null;
            if (!context) continue;

            if (context.isContextLost()) {
                // Externally lost (GPU reset, too many live contexts). drawScene would
                // bail out every frame and render nothing at all, so say so out loud.
                console.warn(`GlintCanvas: the "${version}" context of this canvas is lost and cannot be restored. Rendering stays blank until the canvas is recreated.`);
            }

            this.activeVersion = version;
            return context;
        }

        this.activeVersion = null;
        return null;
    }

    private init(): void {
        if (this.isInitialized) return;
        this.gl = this.createContext();
        if (!this.gl) {
            throw new Error(`WebGL not supported (requested version: "${this.webglVersion}")`);
        }

        let fps = this.options.fps ?? 60;
        let mobileFps = this.options.mobileFps ?? 30;
        this.maxFps = this.isMobile ? mobileFps : fps;
        this.maxDpr = this.options.maxPixelRatio ?? 2;

        this.isInitialized = true;
        this.isDestroyed = false;

        this.doPulse = false;
        this.doPulseGrow = false;
        this.clickTimer = 0;

        this.clickPosition.moveOutofBounds();
        this.mousePosition.moveOutofBounds();
        this.attachPointerTracker();
        this.pulseSpeed = this.options.pulseSpeed ?? 1;
        this.fragmentSource = this.options.fragmentSource ?? defaultShader;
        if (!this.options.fragmentSource) {
            console.warn("No fragment shader supplied. Using default.")
        }
        if (this.isGlsl3 && this.activeVersion !== "webgl2") {
            throw new Error(`Fragment shader declares "#version 300 es" but the active context is WebGL 1. Set webglVersion to "webgl2" or "auto".`);
        }
        this.pulseEasing = this.options.pulseEasingOverride ?? this.easeInOutQuart;
        this.scale = this.options.scaleModifier ?? new Vector2(1, 1);
        this.zIndex = this.options.zIndex ?? -1;

        const shaderProgram = this.initShaderProgram();
        this.programInfo = {
            program: shaderProgram,
            attribLocations: {
                vertexPosition: this.gl.getAttribLocation(shaderProgram, 'aVertexPosition'),
            },
            uniformLocations: {
                resolution: this.gl.getUniformLocation(shaderProgram, 'uResolution'),
                time: this.gl.getUniformLocation(shaderProgram, "uTime"),
                mouse: this.gl.getUniformLocation(shaderProgram, "uMouse"),
                pulse: this.gl.getUniformLocation(shaderProgram, "uPulse"),
                pulsePos: this.gl.getUniformLocation(shaderProgram, "uPulsePos"),
                scale: this.gl.getUniformLocation(shaderProgram, "uScale")
            },
        };
        if (this.options.uniforms) {
            this.additionalUniforms = this.options.uniforms;
            for (const uniform of this.additionalUniforms) {
                this.programInfo.uniformLocations[uniform.name] = this.gl.getUniformLocation(shaderProgram, uniform.name);
            }
        }
        this.initTextures(shaderProgram);
        this.initTrail(shaderProgram);

        if (this.targetElement) {
            this.targetElement.style.position = "relative";
            this.canvas.style.position = "absolute";
            this.canvas.style.inset = "0";
            this.canvas.style.width = "100%";
            this.canvas.style.height = "100%";
            this.canvas.style.margin = "auto";
            this.canvas.style.borderRadius = "inherit";
            this.canvas.style.zIndex = this.zIndex.toString();

            this.domRectCache = this.canvas.getBoundingClientRect();

            this.targetElement.appendChild(this.canvas);
            this.targetElement.addEventListener("pointerenter", this.onMouseEnter);
            this.targetElement.addEventListener("pointerleave", this.onMouseLeave);
            this.targetElement.addEventListener("pointerdown", this.onClick);
            window.addEventListener("scroll", this.onScroll, { passive: true, capture: true });
            window.addEventListener("resize", this.onResize);


            this.resizeObserver = new ResizeObserver(() => this.onResize());
            this.resizeObserver.observe(this.targetElement);

            this.initBuffers();
            this.onResize();
            this.onScroll();

            return;
        }

        this.domRectCache = this.canvas.getBoundingClientRect();

        this.initBuffers();
        this.onResize();
        this.onScroll();

        window.addEventListener("scroll", this.onScroll, { passive: true, capture: true });
        window.addEventListener("resize", this.onResize);
        this.canvas.addEventListener("pointerenter", this.onMouseEnter);
        this.canvas.addEventListener("pointerleave", this.onMouseLeave);
        this.canvas.addEventListener("pointerdown", this.onClick);
    }

    public startRender(): void {
        this.renderRequested = true;

        if (this.isInitialized) {
            this.startLoop();
        }
    }

    private startLoop(): void {
        if (this.isRendering) return;
        if (!this.isInitialized || !this.gl || !this.programInfo) return;

        this.isRendering = true;

        const frameDuration = 1000 / this.maxFps;
        let lastFrameTime = 0;

        const loop = (now: number) => {
            if (!this.isRendering) return;
            if (!this.isInitialized || !this.gl || !this.programInfo) {
                this.isRendering = false;
                return;
            }

            if (!this.doPause) {
                const delta = now - lastFrameTime;

                if (now - lastFrameTime >= frameDuration) {
                    const time = (now - this.startTime) / 1000;
                    lastFrameTime = now;

                    this.options.onUpdate?.(this, time, delta / 1000);
                    this.drawScene(time, delta);
                }
            }

            this.animationFrameId = requestAnimationFrame(loop);
        };

        this.animationFrameId = requestAnimationFrame(loop);
    }

    private deactivate(): void {
        if (!this.isInitialized) return;

        if (this.animationFrameId !== null) {
            cancelAnimationFrame(this.animationFrameId);
            this.animationFrameId = null;
        }

        this.isRendering = false;

        this.resizeObserver?.disconnect();
        this.resizeObserver = null;

        window.removeEventListener("scroll", this.onScroll, { capture: true });
        window.removeEventListener("resize", this.onResize);

        this.detachPointerTracker();

        this.canvas.removeEventListener("pointerenter", this.onMouseEnter);
        this.canvas.removeEventListener("pointerleave", this.onMouseLeave);
        this.canvas.removeEventListener("pointerdown", this.onClick);

        this.targetElement?.removeEventListener("pointerdown", this.onClick);
        this.targetElement?.removeEventListener("pointerenter", this.onMouseEnter);
        this.targetElement?.removeEventListener("pointerleave", this.onMouseLeave);

        if (this.gl) {
            this.deleteTextures();
            this.deleteTrail();

            if (this.positionBuffer) {
                this.gl.deleteBuffer(this.positionBuffer);
                this.positionBuffer = null;
            }

            if (this.programInfo?.program) {
                this.gl.deleteProgram(this.programInfo.program);
            }

            if (this.vertexShader) {
                this.gl.deleteShader(this.vertexShader);
                this.vertexShader = null;
            }

            if (this.fragmentShader) {
                this.gl.deleteShader(this.fragmentShader);
                this.fragmentShader = null;
            }

            // Losing the context returns it to the browser's context budget, but it can
            // never be re-acquired from the same canvas element - getContext() keeps
            // handing back the lost one. Only do it when a fresh canvas replaces this
            // one; a caller-supplied canvas without a targetElement has to keep its
            // context so the next init() can reuse it.
            if (this.targetElement) {
                const loseContext = this.gl.getExtension("WEBGL_lose_context");
                loseContext?.loseContext();
                this.replaceCanvasAfterContextLoss();
            }
        }

        this.programInfo = null;
        this.gl = null;
        this.activeVersion = null;
        this.isInitialized = false;
    }

    public destroy(): void {
        if (this.isDestroyed) return;

        this.isDestroyed = true;

        this.intersectionObserver?.disconnect();
        this.intersectionObserver = null;

        this.deactivate();

        if (this.canvas.parentElement === this.targetElement) {
            this.targetElement?.removeChild(this.canvas);
        }
    }

    private replaceCanvasAfterContextLoss(): void {
        if (!this.targetElement) return;

        const oldCanvas = this.canvas;
        const newCanvas = oldCanvas.cloneNode(false) as HTMLCanvasElement;

        oldCanvas.replaceWith(newCanvas);

        this.canvas = newCanvas;

        this.canvas.style.position = "absolute";
        this.canvas.style.inset = "0";
        this.canvas.style.width = "100%";
        this.canvas.style.height = "100%";
        this.canvas.style.margin = "auto";
        this.canvas.style.borderRadius = "inherit";
        this.canvas.style.zIndex = this.zIndex.toString();
    }

    public pause(): void {
        this.doPause = true;
        this.options.onPause?.(this);
    }

    public unpause(): void {
        this.doPause = false;
        this.options.onUnpause?.(this);
    }

    private onScroll = (): void => {
        this.domRectCache = this.canvas.getBoundingClientRect();
    }

    private onClick = (): void => {
        // The window-level capture listener already recorded this pointerdown, so
        // projecting here gives the pulse a correct position even on a touch tap,
        // where no pointermove ever precedes it.
        this.projectPointer();

        this.doPulseGrow = true;
        this.doPulse = true;
        this.clickPosition = Vector2.from(this.mousePosition);
    }

    private onResize = () => {
        let displayW: number;
        let displayH: number;

        if (this.targetElement) {
            const bounds = this.targetElement.getBoundingClientRect();
            displayW = Math.floor(bounds.width * this.dpr);
            displayH = Math.floor(bounds.height * this.dpr);
        } else {
            displayW = Math.floor(this.canvas.clientWidth * this.dpr);
            displayH = Math.floor(this.canvas.clientHeight * this.dpr);
        }

        if (this.canvas.width !== displayW || this.canvas.height !== displayH) {
            this.canvas.width = displayW;
            this.canvas.height = displayH;
            this.gl.viewport(0, 0, displayW, displayH);
        }

        this.domRectCache = this.canvas.getBoundingClientRect();
    }

    /** Hover state only - the mouse uniform is derived from geometry, see projectPointer */
    private onMouseEnter = (): void => {
        this.canvas.classList.add("hover");
        this.options.onHover?.(this);
    }

    private onMouseLeave = (): void => {
        this.canvas.classList.remove("hover");
    }

    /**
     * Projects the shared pointer position into canvas pixel space, or moves the mouse
     * out of bounds while the pointer is not over this canvas.
     *
     * Deliberately derived from geometry rather than from pointerenter/pointerleave:
     * boundary events are hit-tested asynchronously and are not emitted at all when the
     * canvas moves under a stationary pointer. They therefore cannot answer "is the
     * pointer over me" while the page scrolls, nor after a deactivate/init cycle.
     */
    private projectPointer(): void {
        const pointer = GlintCanvas.pointerClient;
        const rect = this.domRectCache;

        if (!pointer || !rect
            || pointer.x < rect.left || pointer.x > rect.right
            || pointer.y < rect.top || pointer.y > rect.bottom) {
            this.mousePosition.moveOutofBounds();
            return;
        }

        const x = (pointer.x - rect.left) * this.dpr;
        const y = (rect.height - (pointer.y - rect.top)) * this.dpr;
        this.mousePosition = new Vector2(x, y);
    }

    private drawScene(time: number, delta: number) {
        if (!this.gl || !this.programInfo || !this.positionBuffer) return;

        if (this.gl.isContextLost()) {
            return;
        }

        this.projectPointer();
        this.runTrailPass(delta);

        const numComponents = 2;
        const type = this.gl.FLOAT;
        const normalize = false;
        const stride = 0;
        const offset = 0;
        this.gl.vertexAttribPointer(
            this.programInfo.attribLocations.vertexPosition,
            numComponents,
            type,
            normalize,
            stride,
            offset);
        this.gl.enableVertexAttribArray(this.programInfo.attribLocations.vertexPosition);
        this.gl.useProgram(this.programInfo.program);
        this.updateUniforms(time, delta);
    }

    private updateUniforms(time: number, delta: number): void {
        if (this.doPulse && this.doPulseGrow) {
            this.clickTimer += (delta / 1000) * this.pulseSpeed;
            if (this.clickTimer >= 1.) {
                this.doPulseGrow = false;
            }
        } else if (this.doPulse && !this.doPulseGrow) {
            this.clickTimer -= (delta / 1000) * this.pulseSpeed;

            if (this.clickTimer <= 0) {
                this.doPulse = false;
                this.doPulseGrow = true;
                this.clickTimer = 0;
                this.clickPosition.moveOutofBounds();
            }
        }

        this.gl.uniform2f(this.programInfo.uniformLocations.pulsePos, this.clickPosition.x, this.clickPosition.y);
        this.gl.uniform1f(this.programInfo.uniformLocations.pulse, this.pulseEasing(this.clickTimer));
        this.gl.uniform1f(this.programInfo.uniformLocations.time, time);
        this.gl.uniform3f(this.programInfo.uniformLocations.resolution, this.canvas.width, this.canvas.height, 1.0);
        this.gl.uniform2f(this.programInfo.uniformLocations.scale, this.scale.x, this.scale.y);
        this.gl.uniform2f(this.programInfo.uniformLocations.mouse, this.mousePosition.x, this.mousePosition.y);

        for (const uniform of this.additionalUniforms) {
            this.setCustomUniform(uniform);
        }
        this.bindTextures();

        const offset = 0;
        const vertexCount = 4;
        this.gl.drawArrays(this.gl.TRIANGLE_STRIP, offset, vertexCount);
    }

    private runTrailPass(deltaMs: number): void {
        if (!this.trailPass) return;
        const gl = this.gl as WebGLRenderingContext;
        const cw = this.canvas.width;
        const ch = this.canvas.height;
        if (cw === 0 || ch === 0) return;

        this.fitTrailToCanvas(this.trailPass);
        const write = 1 - this.trailPass.read;

        // In the trail pass uResolution is the trail texture, as it is the render target.
        // Mouse and radius are scaled from canvas pixels to that resolution.
        const sx = this.trailPass.width / cw;
        const sy = this.trailPass.height / ch;
        const toTrail = (p: Vector2) => p.isOutOfBounds() ? p : new Vector2(p.x * sx, p.y * sy);

        // The last three pointer positions. The shader draws a quadratic Bezier from the
        // midpoint of older/old to the midpoint of old/cur with old as control point, so
        // consecutive frames join without a kink.
        let cur = toTrail(this.mousePosition);
        let old = toTrail(this.mousePrev);
        let older = toTrail(this.mousePrevPrev);
        // Never draw from/to (-9999, -9999): collapse the missing points onto the known ones.
        // On leaving, cur falls back to old, which finishes the pending half segment.
        const oldMissing = old.isOutOfBounds();
        if (cur.isOutOfBounds()) cur = old;
        if (oldMissing) old = cur;
        // A gap in the history also invalidates everything before it
        if (oldMissing || older.isOutOfBounds()) older = old;

        // Pointer velocity for the flow map in canvas heights per second, at most length 1
        const velocity = new Vector2(0, 0);
        const seconds = Math.min(deltaMs, 100) / 1000;
        if (seconds > 0 && !this.mousePosition.isOutOfBounds() && !this.mousePrev.isOutOfBounds()) {
            velocity.x = (this.mousePosition.x - this.mousePrev.x) / ch / seconds;
            velocity.y = (this.mousePosition.y - this.mousePrev.y) / ch / seconds;
            const speed = velocity.magnitude();
            if (speed > 1) {
                velocity.x /= speed;
                velocity.y /= speed;
            }
        }

        gl.bindFramebuffer(gl.FRAMEBUFFER, this.trailPass.fbos[write]);
        gl.viewport(0, 0, this.trailPass.width, this.trailPass.height);
        gl.useProgram(this.trailPass.program);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(0);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.trailPass.textures[this.trailPass.read]);
        gl.uniform1i(this.trailPass.uniforms.prev, 0);
        gl.uniform3f(this.trailPass.uniforms.resolution, this.trailPass.width, this.trailPass.height, 1.0);
        gl.uniform2f(this.trailPass.uniforms.scale, this.scale.x, this.scale.y);
        gl.uniform2f(this.trailPass.uniforms.mouse, cur.x, cur.y);
        gl.uniform2f(this.trailPass.uniforms.mouseOld, old.x, old.y);
        gl.uniform2f(this.trailPass.uniforms.mouseOlder, older.x, older.y);
        gl.uniform2f(this.trailPass.uniforms.velocity, velocity.x, velocity.y);
        gl.uniform1f(this.trailPass.uniforms.flowEnabled, this.trailPass.format.float ? 1 : 0);
        // At least 1/255, otherwise the value never reaches zero in the 8-bit texture
        gl.uniform1f(this.trailPass.uniforms.fade, this.trailPass.fade * (deltaMs / 1000));
        gl.uniform1f(this.trailPass.uniforms.radius, this.trailPass.radius * this.dpr * sy);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, this.canvas.width, this.canvas.height);

        this.trailPass.read = write;
        this.mousePrevPrev = this.mousePrev;
        this.mousePrev = Vector2.from(this.mousePosition);
    }

    /** Keeps a canvas-relative trail texture in sync with the canvas size. Resizing clears the trail. */
    /** Half float where the context can render to it, 8 bit otherwise. */
    private pickTrailFormat(): TrailFormat {
        const gl = this.gl as WebGLRenderingContext;

        if (this.activeVersion === "webgl2") {
            const gl2 = this.gl as WebGL2RenderingContext;
            // Either extension makes RGBA16F renderable. Half float is plenty for a trail
            // and, unlike RGBA32F, can be filtered linearly without another extension.
            if (gl2.getExtension("EXT_color_buffer_float") || gl2.getExtension("EXT_color_buffer_half_float")) {
                return { internalFormat: gl2.RGBA16F, type: gl2.HALF_FLOAT, float: true };
            }
        } else {
            const halfFloat = gl.getExtension("OES_texture_half_float");
            if (halfFloat && gl.getExtension("OES_texture_half_float_linear")) {
                // Not exposed everywhere although rendering works, initTrail checks the framebuffer
                gl.getExtension("EXT_color_buffer_half_float");
                return { internalFormat: gl.RGBA, type: halfFloat.HALF_FLOAT_OES, float: true };
            }
        }

        return { internalFormat: gl.RGBA, type: gl.UNSIGNED_BYTE, float: false };
    }

    private fitTrailToCanvas(trailPass: TrailPass): void {
        if (this.trailPass.scale === null) return;
        const gl = this.gl as WebGLRenderingContext;

        const max = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
        const width = Math.min(max, Math.max(1, Math.round(this.canvas.width * this.trailPass.scale)));
        const height = Math.min(max, Math.max(1, Math.round(this.canvas.height * this.trailPass.scale)));
        if (width === this.trailPass.width && height === this.trailPass.height) return;

        gl.activeTexture(gl.TEXTURE0);
        for (const texture of this.trailPass.textures) {
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.texImage2D(gl.TEXTURE_2D, 0, this.trailPass.format.internalFormat, width, height, 0, gl.RGBA, this.trailPass.format.type, null);
        }
        this.trailPass.width = width;
        this.trailPass.height = height;
        this.mousePrev.moveOutofBounds();
        this.mousePrevPrev.moveOutofBounds();
    }

    public setCustomUniform(uniform: Uniform): void {
        const name = uniform.name;
        const value = uniform.value;
        if (value instanceof Vector2) {
            this.gl.uniform2f(this.programInfo.uniformLocations[name], value.x, value.y);
            return;
        }
        if (typeof value === "number") {
            this.gl.uniform1f(this.programInfo.uniformLocations[name], value as number);
        }
    }

    private initBuffers() {
        this.positionBuffer = this.gl.createBuffer();
        this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.positionBuffer);

        const positions = [
            1.0, 1.0,
            -1.0, 1.0,
            1.0, -1.0,
            -1.0, -1.0,
        ];

        this.gl.bufferData(this.gl.ARRAY_BUFFER, new Float32Array(positions), this.gl.STATIC_DRAW);
    }

    private initShaderProgram(): WebGLProgram {
        this.vertexShader = this.loadShader(this.gl, this.gl.VERTEX_SHADER, this.vertexSource);
        this.fragmentShader = this.loadShader(this.gl, this.gl.FRAGMENT_SHADER, this.fragmentSource);

        const shaderProgram = this.gl.createProgram();
        this.gl.attachShader(shaderProgram, this.vertexShader);
        this.gl.attachShader(shaderProgram, this.fragmentShader);
        this.gl.linkProgram(shaderProgram);


        if (!this.gl.getProgramParameter(shaderProgram, this.gl.LINK_STATUS)) {
            throw new Error('Unable to initialize the shader program: ' + this.gl.getProgramInfoLog(shaderProgram));
        }

        return shaderProgram;
    }

    private loadShader(gl: WebGLRenderingContext | WebGL2RenderingContext, type: number, source: string): WebGLShader {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);

        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            // Read the log first: a deleted shader raises INVALID_VALUE and returns null.
            const log = gl.getShaderInfoLog(shader);
            gl.deleteShader(shader);
            const stage = type === gl.VERTEX_SHADER ? "vertex" : "fragment";
            throw new Error(`An error occurred compiling the ${stage} shader (${this.activeVersion}, GLSL ES ${this.isGlsl3 ? "3.00" : "1.00"}): ${log}`);
        }

        return shader;
    }

    private initTextures(program: WebGLProgram): void {
        // WebGL 2 is a superset for everything used here; the narrower type keeps the
        // texImage2D overloads resolvable on the union.
        const gl = this.gl as WebGLRenderingContext;
        const requested = this.options.textures ?? [];
        this.textures = [];
        if (requested.length === 0) return;

        const maxUnits = gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) as number;
        if (requested.length > maxUnits) {
            throw new Error(`${requested.length} textures requested, but the fragment shader can sample at most ${maxUnits} on this device.`);
        }

        requested.forEach((options, unit) => {
            const samplerLocation = gl.getUniformLocation(program, options.name);
            if (samplerLocation === null) {
                console.warn(`GlintCanvas: texture "${options.name}" has no matching "uniform sampler2D ${options.name};" in the fragment shader, or the sampler is never used.`);
            }

            const slot: TextureSlot = {
                options,
                unit,
                texture: gl.createTexture(),
                samplerLocation,
                resolutionLocation: gl.getUniformLocation(program, `${options.name}Resolution`),
                width: 1,
                height: 1,
            };
            this.textures.push(slot);

            // Transparent 1x1 placeholder: the shader has something valid to sample
            // while the image is still downloading.
            gl.activeTexture(gl.TEXTURE0 + unit);
            gl.bindTexture(gl.TEXTURE_2D, slot.texture);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

            this.resolveTextureSource(slot);
        });
    }

    private initTrail(mainProgram: WebGLProgram): void {
        const options = this.options.trail;
        if (!options) return;

        const gl = this.gl as WebGLRenderingContext;
        const unit = this.textures.length;
        const maxUnits = gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) as number;
        if (unit >= maxUnits) {
            throw new Error("GlintCanvas: no free texture unit left for the trail pass.");
        }

        const disableOnMobile = options.disableOnMobile === undefined || options.disableOnMobile === true;
        if (disableOnMobile && this.isMobile) {
            const samplerName = options.name ?? "uTrail";
            const texture = gl.createTexture();
            gl.activeTexture(gl.TEXTURE0 + unit);
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            this.trailPlaceholder = {
                texture,
                unit,
                samplerLocation: gl.getUniformLocation(mainProgram, samplerName),
                resolutionLocation: gl.getUniformLocation(mainProgram, `${samplerName}Resolution`),
            };
            return;
        }

        const scale = options.size ? null : (options.scale ?? 0.25);
        // Canvas-relative mode starts with a placeholder, fitTrailToCanvas sets the real size
        const width = options.size ? Math.max(1, Math.round(options.size.x)) : 1;
        const height = options.size ? Math.max(1, Math.round(options.size.y)) : 1;
        const name = options.name ?? "uTrail";

        const vertexShader = this.loadShader(gl, gl.VERTEX_SHADER, this.vertexSource);
        const fragmentShader = this.loadShader(gl, gl.FRAGMENT_SHADER, this.trailFragmentSource);
        const program = gl.createProgram();
        gl.attachShader(program, vertexShader);
        gl.attachShader(program, fragmentShader);
        gl.bindAttribLocation(program, 0, "aVertexPosition");
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            throw new Error("Unable to link the trail program: " + gl.getProgramInfoLog(program));
        }

        const make = (format: TrailFormat) => {
            const texture = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.texImage2D(gl.TEXTURE_2D, 0, format.internalFormat, width, height, 0, gl.RGBA, format.type, null);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

            const fbo = gl.createFramebuffer();
            gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
            const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
            return { texture, fbo, complete };
        };

        let format = this.pickTrailFormat();
        let a = make(format);
        if (format.float && !a.complete) {
            gl.deleteTexture(a.texture);
            gl.deleteFramebuffer(a.fbo);
            format = { internalFormat: gl.RGBA, type: gl.UNSIGNED_BYTE, float: false };
            a = make(format);
        }
        if (!format.float) {
            console.warn("GlintCanvas: no float render target available. The trail falls back to 8 bit, its flow map (.ba) stays zero.");
        }
        const b = make(format);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);

        this.trailPass = {
            name, width, height,
            fade: options.fade ?? 2,
            radius: options.radius ?? 40,
            scale,
            format,
            program, vertexShader, fragmentShader,
            textures: [a.texture, b.texture],
            fbos: [a.fbo, b.fbo],
            read: 0,
            unit,
            uniforms: {
                prev: gl.getUniformLocation(program, "uPrev"),
                resolution: gl.getUniformLocation(program, "uResolution"),
                scale: gl.getUniformLocation(program, "uScale"),
                mouse: gl.getUniformLocation(program, "uMouse"),
                mouseOld: gl.getUniformLocation(program, "uMouseOld"),
                mouseOlder: gl.getUniformLocation(program, "uMouseOlder"),
                velocity: gl.getUniformLocation(program, "uVelocity"),
                flowEnabled: gl.getUniformLocation(program, "uFlowEnabled"),
                fade: gl.getUniformLocation(program, "uFade"),
                radius: gl.getUniformLocation(program, "uRadius"),
            },
            samplerLocation: gl.getUniformLocation(mainProgram, name),
            resolutionLocation: gl.getUniformLocation(mainProgram, `${name}Resolution`),
        };
        this.mousePrev.moveOutofBounds();
        this.mousePrevPrev.moveOutofBounds();
    }

    /** Uploads the source right away when it is available, otherwise once it has loaded. */
    private resolveTextureSource(slot: TextureSlot): void {
        const src = slot.options.src;

        if (typeof src !== "string") {
            if (src instanceof HTMLImageElement && !src.complete) {
                this.uploadWhenLoaded(slot, src);
            } else {
                this.uploadTexture(slot, src);
            }
            return;
        }

        let image = this.imageCache.get(src);
        if (!image) {
            image = new Image();
            // Has to be set before src: without CORS the request still succeeds, but
            // the image is tainted and texImage2D throws a SecurityError.
            image.crossOrigin = slot.options.crossOrigin ?? "anonymous";
            image.src = src;
            this.imageCache.set(src, image);
        }

        if (image.complete && image.naturalWidth > 0) {
            this.uploadTexture(slot, image);
            return;
        }

        this.uploadWhenLoaded(slot, image);
    }

    private uploadWhenLoaded(slot: TextureSlot, image: HTMLImageElement): void {
        const onLoad = (): void => {
            image.removeEventListener("error", onError);
            // deactivate() released the slot while the download was running. The next
            // init() creates a fresh slot and finds the image in the cache.
            if (slot.texture === null || !this.gl) return;
            this.uploadTexture(slot, image);
        };
        const onError = (): void => {
            image.removeEventListener("load", onLoad);
            if (typeof slot.options.src === "string") {
                this.imageCache.delete(slot.options.src);
            }
            console.warn(`GlintCanvas: texture "${slot.options.name}" could not be loaded from "${image.src}".`);
        };

        image.addEventListener("load", onLoad, { once: true });
        image.addEventListener("error", onError, { once: true });
    }

    private uploadTexture(slot: TextureSlot, source: TexImageSource): void {
        const gl = this.gl as WebGLRenderingContext;
        const options = slot.options;
        const { width, height } = GlintCanvas.sourceSize(source);
        if (width === 0 || height === 0) {
            console.warn(`GlintCanvas: texture "${options.name}" has no image data and was skipped.`);
            return;
        }

        const filter = options.filter ?? "linear";
        let wrap = options.wrap ?? "clamp";

        // WebGL 1 restricts non-power-of-two textures to clamp wrapping without mipmaps.
        const isPot = GlintCanvas.isPowerOf2(width) && GlintCanvas.isPowerOf2(height);
        const npotRestricted = this.activeVersion === "webgl" && !isPot;
        if (npotRestricted && wrap !== "clamp") {
            console.warn(`GlintCanvas: texture "${options.name}" is ${width}x${height}, not a power of two. WebGL 1 only supports "clamp" wrapping for it, falling back. Use webglVersion "webgl2" or "auto", or resize the image.`);
            wrap = "clamp";
        }
        const useMipmaps = filter === "linear" && !npotRestricted;

        gl.activeTexture(gl.TEXTURE0 + slot.unit);
        gl.bindTexture(gl.TEXTURE_2D, slot.texture);
        // Unpack state is global to the context, so set it per upload rather than once.
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, options.flipY ?? true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);

        const glWrap = wrap === "repeat" ? gl.REPEAT
            : wrap === "mirror" ? gl.MIRRORED_REPEAT
                : gl.CLAMP_TO_EDGE;
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, glWrap);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, glWrap);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === "nearest" ? gl.NEAREST : gl.LINEAR);

        if (useMipmaps) {
            gl.generateMipmap(gl.TEXTURE_2D);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        } else {
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter === "nearest" ? gl.NEAREST : gl.LINEAR);
        }

        slot.width = width;
        slot.height = height;
    }

    /** Binds every texture to its unit and points the sampler uniforms at them. */
    private bindTextures(): void {
        for (const slot of this.textures) {
            this.gl.activeTexture(this.gl.TEXTURE0 + slot.unit);
            this.gl.bindTexture(this.gl.TEXTURE_2D, slot.texture);
            this.gl.uniform1i(slot.samplerLocation, slot.unit);
            this.gl.uniform2f(slot.resolutionLocation, slot.width, slot.height);
        }

        const t = this.trailPass;
        if (t) {
            this.gl.activeTexture(this.gl.TEXTURE0 + t.unit);
            this.gl.bindTexture(this.gl.TEXTURE_2D, t.textures[t.read]);
            this.gl.uniform1i(t.samplerLocation, t.unit);
            this.gl.uniform2f(t.resolutionLocation, t.width, t.height);
        }

        const placeholder = this.trailPlaceholder;
        if (placeholder) {
            this.gl.activeTexture(this.gl.TEXTURE0 + placeholder.unit);
            this.gl.bindTexture(this.gl.TEXTURE_2D, placeholder.texture);
            this.gl.uniform1i(placeholder.samplerLocation, placeholder.unit);
            this.gl.uniform2f(placeholder.resolutionLocation, 1, 1);
        }
    }

    private deleteTrail(): void {
        if (!this.gl) return;
        if (this.trailPlaceholder) {
            this.gl.deleteTexture(this.trailPlaceholder.texture);
            this.trailPlaceholder = null;
        }

        const t = this.trailPass;
        if (!t) return;
        t.textures.forEach(x => this.gl.deleteTexture(x));
        t.fbos.forEach(x => this.gl.deleteFramebuffer(x));
        this.gl.deleteProgram(t.program);
        this.gl.deleteShader(t.vertexShader);
        this.gl.deleteShader(t.fragmentShader);
        this.trailPass = null;
    }

    private deleteTextures(): void {
        for (const slot of this.textures) {
            if (slot.texture) {
                this.gl.deleteTexture(slot.texture);
            }
            slot.texture = null;
        }
        this.textures = [];
    }

    private static sourceSize(source: TexImageSource): { width: number, height: number } {
        if (source instanceof HTMLImageElement) {
            return { width: source.naturalWidth, height: source.naturalHeight };
        }
        if (source instanceof HTMLVideoElement) {
            return { width: source.videoWidth, height: source.videoHeight };
        }
        if ("displayWidth" in source) {
            return { width: source.displayWidth, height: source.displayHeight };
        }
        return { width: source.width, height: source.height };
    }

    private static isPowerOf2(value: number): boolean {
        return (value & (value - 1)) === 0;
    }

    private get dpr(): number {
        return Math.min(window.devicePixelRatio || 1, this.maxDpr);
    }

    /**
     * Default easing function. From https://easings.net
     */
    private easeInOutQuart(x: number): number {
        return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
    }

    /** True when the fragment source declares GLSL ES 3.00. */
    private get isGlsl3(): boolean {
        return /^\s*#version\s+300\s+es\b/.test(this.fragmentSource ?? "");
    }

    /** Vertex shader matching the GLSL version of the fragment source.
     * Both stages have to declare the same version or linking fails.
     */
    private get vertexSource(): string {
        // No leading whitespace: #version has to be the first token of the source.
        if (this.isGlsl3) {
            return `#version 300 es
                in vec4 aVertexPosition;
                void main() {
                    gl_Position = aVertexPosition;
                }`;
        }

        return `attribute vec4 aVertexPosition;
                void main() {
                    gl_Position = aVertexPosition;
                }`;
    }

    /** Trail shader in the same GLSL version as the main shader, so both can share the vertex source. */
    private get trailFragmentSource(): string {
        if (this.isGlsl3) {
            return `#version 300 es
                    precision highp float;
                    uniform sampler2D uPrev;
                    uniform vec3 uResolution;
                    uniform vec2 uScale;
                    uniform vec2 uMouse;
                    uniform vec2 uMouseOld;
                    uniform vec2 uMouseOlder;
                    uniform vec2 uVelocity;
                    uniform float uFlowEnabled;
                    uniform float uFade;
                    uniform float uRadius;

                    out vec4 outColor;

                    float distToSegment(vec2 p, vec2 a, vec2 b) {
                        vec2 pa = p - a, ba = b - a;
                        float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0., 1.);
                        return length(pa - ba * h);
                    }

                    // Distance to the quadratic Bezier a -> c with control point b. Subdivided
                    // instead of solved exactly: the closed form breaks down on straight moves.
                    float distToCurve(vec2 p, vec2 a, vec2 b, vec2 c) {
                        float d = 1e9;
                        vec2 from = a;
                        for (int i = 1; i <= 8; i++) {
                            float t = float(i) / 8.;
                            vec2 to = mix(mix(a, b, t), mix(b, c, t), t);
                            d = min(d, distToSegment(p, from, to));
                            from = to;
                        }
                        return d;
                    }

                    void main() {
                        vec2 fragCoord = gl_FragCoord.xy / uScale.xy;
                        vec2 uv = (fragCoord.xy / uResolution.xy - .5) * 2.;
                        float aspect = uResolution.x / uResolution.y;
                        uv.x *= aspect;

                        vec2 mouse = (uMouse.xy / uScale.xy / uResolution.xy - .5) * 2.;
                        mouse.x *= aspect;
                        vec2 mouseOld = (uMouseOld.xy / uScale.xy / uResolution.xy - .5) * 2.;
                        mouseOld.x *= aspect;
                        vec2 mouseOlder = (uMouseOlder.xy / uScale.xy / uResolution.xy - .5) * 2.;
                        mouseOlder.x *= aspect;
                        float radius = uRadius / uScale.y / uResolution.y * 2.;

                        vec2 curveStart = (mouseOlder + mouseOld) * .5;
                        vec2 curveEnd = (mouseOld + mouse) * .5;

                        vec4 last = texture(uPrev, gl_FragCoord.xy / uResolution.xy);

                        // g holds the trail without the tip, only that is carried over to the next frame
                        float prev = max(last.g - uFade, 0.);
                        float curve = 1. - smoothstep(0., radius, distToCurve(uv, curveStart, mouseOld, curveEnd));
                        float trail = max(prev, curve);

                        // The curve ends half a segment behind the pointer. The straight tip closes that
                        // gap for this frame only, baked in it would bring the corners back.
                        float tip = 1. - smoothstep(0., radius, distToSegment(uv, curveEnd, mouse));

                        // Flow map in ba: the pointer velocity, painted with the same brush and fading
                        // back to zero. Signed, so it only exists on a float target.
                        vec2 flow = last.ba;
                        float flowLength = length(flow);
                        flow *= max(flowLength - uFade, 0.) / max(flowLength, 1e-6);
                        // A slow or resting pointer must not wipe out what is already there
                        flow = mix(flow, uVelocity, curve * min(length(uVelocity) * 3., 1.));

                        outColor = vec4(max(trail, tip), trail, flow * uFlowEnabled);
                    }`;
        }
        return `precision highp float;
                uniform sampler2D uPrev;
                uniform vec3 uResolution;
                uniform vec2 uScale;
                uniform vec2 uMouse;
                uniform vec2 uMouseOld;
                uniform vec2 uMouseOlder;
                uniform vec2 uVelocity;
                uniform float uFlowEnabled;
                uniform float uFade;
                uniform float uRadius;

                float distToSegment(vec2 p, vec2 a, vec2 b) {
                    vec2 pa = p - a, ba = b - a;
                    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0., 1.);
                    return length(pa - ba * h);
                }

                // Distance to the quadratic Bezier a -> c with control point b. Subdivided
                // instead of solved exactly: the closed form breaks down on straight moves.
                float distToCurve(vec2 p, vec2 a, vec2 b, vec2 c) {
                    float d = 1e9;
                    vec2 from = a;
                    for (int i = 1; i <= 8; i++) {
                        float t = float(i) / 8.;
                        vec2 to = mix(mix(a, b, t), mix(b, c, t), t);
                        d = min(d, distToSegment(p, from, to));
                        from = to;
                    }
                    return d;
                }

                void main() {
                    vec2 fragCoord = gl_FragCoord.xy / uScale.xy;
                    vec2 uv = (fragCoord.xy / uResolution.xy - .5) * 2.;
                    float aspect = uResolution.x / uResolution.y;
                    uv.x *= aspect;

                    vec2 mouse = (uMouse.xy / uScale.xy / uResolution.xy - .5) * 2.;
                    mouse.x *= aspect;
                    vec2 mouseOld = (uMouseOld.xy / uScale.xy / uResolution.xy - .5) * 2.;
                    mouseOld.x *= aspect;
                    vec2 mouseOlder = (uMouseOlder.xy / uScale.xy / uResolution.xy - .5) * 2.;
                    mouseOlder.x *= aspect;
                    float radius = uRadius / uScale.y / uResolution.y * 2.;

                    vec2 curveStart = (mouseOlder + mouseOld) * .5;
                    vec2 curveEnd = (mouseOld + mouse) * .5;

                    vec4 last = texture2D(uPrev, gl_FragCoord.xy / uResolution.xy);

                    // g holds the trail without the tip, only that is carried over to the next frame
                    float prev = max(last.g - uFade, 0.);
                    float curve = 1. - smoothstep(0., radius, distToCurve(uv, curveStart, mouseOld, curveEnd));
                    float trail = max(prev, curve);

                    // The curve ends half a segment behind the pointer. The straight tip closes that
                    // gap for this frame only, baked in it would bring the corners back.
                    float tip = 1. - smoothstep(0., radius, distToSegment(uv, curveEnd, mouse));

                    // Flow map in ba: the pointer velocity, painted with the same brush and fading
                    // back to zero. Signed, so it only exists on a float target.
                    vec2 flow = last.ba;
                    float flowLength = length(flow);
                    flow *= max(flowLength - uFade, 0.) / max(flowLength, 1e-6);
                    // A slow or resting pointer must not wipe out what is already there
                    flow = mix(flow, uVelocity, curve * min(length(uVelocity) * 3., 1.));

                    gl_FragColor = vec4(max(trail, tip), trail, flow * uFlowEnabled);
                }`;

    }
}