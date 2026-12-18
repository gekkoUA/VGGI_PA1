'use strict';

let gl;
let surface, lightSphere;
let paused = false;
let maps;
let pivotU = 0.5, pivotV = 0.5, texScale = 1.0;
function initPivotControls() {
    const slider = document.getElementById('scaleSlider');
    function sync() {
        document.getElementById('pivotUVal').textContent = pivotU.toFixed(2);
        document.getElementById('pivotVVal').textContent = pivotV.toFixed(2);
        document.getElementById('scaleVal').textContent = texScale.toFixed(2);
        slider.value = texScale;
    }
    slider.addEventListener('input', () => {
        texScale = Number(slider.value);
        sync();
    });
    const move = (x, step) => Math.min(50, Math.max(0, Math.round(x*50) + step)) / 50;
    window.addEventListener('keydown', e => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        switch (e.code) {
            case 'KeyA': pivotU = move(pivotU, -1); break;
            case 'KeyD': pivotU = move(pivotU,  1); break;
            case 'KeyW': pivotV = move(pivotV,  1); break;
            case 'KeyS': pivotV = move(pivotV, -1); break;
            case 'KeyR': pivotU = pivotV = 0.5; texScale = 1; break;
            default: return;
        }
        sync();
    });
    sync();
}
let shProgram;
let spaceball;

let lightAngle = 1.1;
let uSteps = 30;
let vSteps = 30;

function deg2rad(angle) {
    return angle * Math.PI / 180;
}

function ShaderProgram(name, program) {
    this.name = name;
    this.prog = program;

    this.iAttribVertex = -1;
    this.iAttribNormal = -1;

    this.iModelViewProjectionMatrix = -1;
    this.iModelViewMatrix = -1;
    this.iNormalMatrix = -1;
    this.iLightPosition = -1;

    this.Use = function() {
        gl.useProgram(this.prog);
    };
}


function getNormalMatrix(mv) {
    let inv = m4.inverse(mv);
    let invT = m4.transpose(inv);
    return [
        invT[0], invT[1], invT[2],
        invT[4], invT[5], invT[6],
        invT[8], invT[9], invT[10]
    ];
}

function draw() {
    gl.clearColor(0.055, 0.069, 0.10, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    let projection = m4.perspective(0.50, 1, 1, 50);
    let modelView = spaceball.getViewMatrix();
    let rotateToPointZero = m4.axisRotation([0.707, 0.707, 0], 0.7);
    let translateToPointZero = m4.translation(0, 0, -20);

    let matAccum0 = m4.multiply(rotateToPointZero, modelView);
    let matAccum1 = m4.multiply(translateToPointZero, matAccum0);
    let modelViewProjection = m4.multiply(projection, matAccum1);

    let normalMatrix = getNormalMatrix(matAccum1);


    const radius = 4.25;
    let lightWorldPos = [
        radius * Math.cos(lightAngle),
        1.2,
        radius * Math.sin(lightAngle)
    ];


    let lightViewPos = m4.transformPoint(matAccum1, lightWorldPos);

    gl.uniformMatrix4fv(shProgram.iModelViewProjectionMatrix, false, modelViewProjection);
    gl.uniformMatrix4fv(shProgram.iModelViewMatrix, false, matAccum1);
    gl.uniformMatrix3fv(shProgram.iNormalMatrix, false, normalMatrix);
    gl.uniform3fv(shProgram.iLightPosition, lightViewPos);

    maps.forEach((map, unit) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, map.texture);
        gl.uniform1i(map.enabled, map.checkbox.checked ? 1 : 0);
    });
    gl.uniform2f(shProgram.iPivot, pivotU, pivotV);
    gl.uniform1f(shProgram.iTexScale, texScale);
    gl.uniform1i(shProgram.iShowPivot, document.getElementById('showPivotCheckbox').checked ? 1 : 0);
    gl.uniform1i(shProgram.iMarker, 0);
    surface.Draw();

    // Use the exact same light position as the lighting uniform.
    const markerMVP = m4.multiply(modelViewProjection, m4.translation(...lightWorldPos));
    gl.uniformMatrix4fv(shProgram.iModelViewProjectionMatrix, false, markerMVP);
    gl.uniform1i(shProgram.iMarker, 1);
    lightSphere.Draw();
}

let previousTime;
function animate(time) {
    const dt = previousTime === undefined ? 0 : (time - previousTime) / 1000;
    previousTime = time;
    if (!paused) lightAngle += 0.8 * Math.min(dt, 0.1);
    draw();
    requestAnimationFrame(animate);
}

function updateSurface() {
    surface.BufferData(CreateNeoviusSurfaceData(uSteps, vSteps));
}

function createProgram(gl, vShader, fShader) {
    let vsh = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vsh, vShader);
    gl.compileShader(vsh);
    if (!gl.getShaderParameter(vsh, gl.COMPILE_STATUS)) {
        throw new Error("Error in vertex shader:  " + gl.getShaderInfoLog(vsh));
    }

    let fsh = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fsh, fShader);
    gl.compileShader(fsh);
    if (!gl.getShaderParameter(fsh, gl.COMPILE_STATUS)) {
        throw new Error("Error in fragment shader:  " + gl.getShaderInfoLog(fsh));
    }

    let prog = gl.createProgram();
    gl.attachShader(prog, vsh);
    gl.attachShader(prog, fsh);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        throw new Error("Link error in program:  " + gl.getProgramInfoLog(prog));
    }
    return prog;
}

function init() {
    let canvas;
    try {
        canvas = document.getElementById("webglcanvas");
        gl = canvas.getContext("webgl");
        if (!gl) {
            throw "Browser does not support WebGL";
        }
    }
    catch (e) {
        document.getElementById("message").innerHTML =
            "<p>Sorry, could not get a WebGL graphics context.</p>";
        return;
    }

    try {
        let prog = createProgram(gl, vertexShaderSource, fragmentShaderSource);
        shProgram = new ShaderProgram('Phong', prog);
        shProgram.Use();

        shProgram.iAttribVertex              = gl.getAttribLocation(prog, "vertex");
        shProgram.iAttribNormal              = gl.getAttribLocation(prog, "normal");
        shProgram.iModelViewProjectionMatrix = gl.getUniformLocation(prog, "ModelViewProjectionMatrix");
        shProgram.iModelViewMatrix           = gl.getUniformLocation(prog, "ModelViewMatrix");
        shProgram.iNormalMatrix              = gl.getUniformLocation(prog, "NormalMatrix");
        shProgram.iLightPosition             = gl.getUniformLocation(prog, "uLightPosition");

        shProgram.iMarker = gl.getUniformLocation(prog, "uMarker");
        shProgram.iAttribTangent = gl.getAttribLocation(prog, 'tangent');
        shProgram.iAttribTexCoord = gl.getAttribLocation(prog, 'texCoord');
        shProgram.iPivot = gl.getUniformLocation(prog, 'uPivot');
        shProgram.iTexScale = gl.getUniformLocation(prog, 'uTexScale');
        shProgram.iShowPivot = gl.getUniformLocation(prog, 'uShowPivot');
        initPivotControls();
        maps = initMaps(gl, prog);
        lightSphere = new Model("Point light");
        lightSphere.BufferData(createLightSphere());
        surface = new Model("Neovius Surface");
        updateSurface();

        gl.enable(gl.DEPTH_TEST);
    }
    catch (e) {
        document.getElementById("message").innerHTML =
            "<p>Sorry, could not initialize the WebGL graphics context: " + e + "</p>";
        return;
    }

    spaceball = new TrackballRotator(canvas, draw, 0);


    const uSlider = document.getElementById("uSlider");
    const vSlider = document.getElementById("vSlider");
    const uVal = document.getElementById("uVal");
    const vVal = document.getElementById("vVal");

    uSlider.addEventListener("input", () => {
        uSteps = parseInt(uSlider.value, 10);
        uVal.textContent = uSteps;
        updateSurface();
    });

    vSlider.addEventListener("input", () => {
        vSteps = parseInt(vSlider.value, 10);
        vVal.textContent = vSteps;
        updateSurface();
    });

    document.getElementById("save").onclick = function() {
        // Render a higher-resolution still with the current camera and light.
        const w = canvas.width, h = canvas.height;
        try {
            canvas.width = canvas.height = 1200;
            gl.viewport(0, 0, 1200, 1200);
            draw();
            const link = document.createElement('a');
            link.download = 'CGW.png';
            link.href = canvas.toDataURL('image/png');
            link.click();
        } finally {
            canvas.width = w;
            canvas.height = h;
            gl.viewport(0, 0, w, h);
            draw();
        }
    };
    document.getElementById("pause").onclick = function() {
        paused = !paused;
        this.textContent = paused ? "Resume light" : "Pause light";
    };
    requestAnimationFrame(animate);
}