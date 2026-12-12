'use strict';

let gl;
let surface;
let shProgram;
let spaceball;

let diffuseTexture;
let specularTexture;
let normalTexture;

let lightAngle = 0.0;
let uSteps = 30;
let vSteps = 30;

function deg2rad(angle) {
    return angle * Math.PI / 180;
}

function ShaderProgram(name, program) {
    this.name = name;
    this.prog = program;

    this.iAttribVertex   = -1;
    this.iAttribNormal   = -1;
    this.iAttribTangent  = -1;
    this.iAttribTexCoord = -1;

    this.iModelViewProjectionMatrix = -1;
    this.iModelViewMatrix = -1;
    this.iNormalMatrix    = -1;
    this.iLightPosition   = -1;

    this.iDiffuseMap  = -1;
    this.iSpecularMap = -1;
    this.iNormalMap   = -1;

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
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    let projection = m4.perspective(Math.PI / 8, 1, 1, 50);
    let modelView = spaceball.getViewMatrix();
    let rotateToPointZero = m4.axisRotation([0.707, 0.707, 0], 0.7);
    let translateToPointZero = m4.translation(0, 0, -20);

    let matAccum0 = m4.multiply(rotateToPointZero, modelView);
    let matAccum1 = m4.multiply(translateToPointZero, matAccum0);
    let modelViewProjection = m4.multiply(projection, matAccum1);

    let normalMatrix = getNormalMatrix(matAccum1);

    const radius = 6.0;
    let lightWorldPos = [
        radius * Math.cos(lightAngle),
        2.5,
        radius * Math.sin(lightAngle)
    ];
    let lightViewPos = m4.transformPoint(matAccum1, lightWorldPos);

    gl.uniformMatrix4fv(shProgram.iModelViewProjectionMatrix, false, modelViewProjection);
    gl.uniformMatrix4fv(shProgram.iModelViewMatrix, false, matAccum1);
    gl.uniformMatrix3fv(shProgram.iNormalMatrix, false, normalMatrix);
    gl.uniform3fv(shProgram.iLightPosition, lightViewPos);

    // Прив'язка 3 текстур до текстурних блоків TMU 0, 1, 2
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, diffuseTexture);
    gl.uniform1i(shProgram.iDiffuseMap, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, specularTexture);
    gl.uniform1i(shProgram.iSpecularMap, 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, normalTexture);
    gl.uniform1i(shProgram.iNormalMap, 2);

    surface.Draw();
}

function animate() {
    lightAngle += 0.02;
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
        shProgram = new ShaderProgram('ControlTask', prog);
        shProgram.Use();

        shProgram.iAttribVertex   = gl.getAttribLocation(prog, "vertex");
        shProgram.iAttribNormal   = gl.getAttribLocation(prog, "normal");
        shProgram.iAttribTangent  = gl.getAttribLocation(prog, "tangent");
        shProgram.iAttribTexCoord = gl.getAttribLocation(prog, "texCoord");

        shProgram.iModelViewProjectionMatrix = gl.getUniformLocation(prog, "ModelViewProjectionMatrix");
        shProgram.iModelViewMatrix           = gl.getUniformLocation(prog, "ModelViewMatrix");
        shProgram.iNormalMatrix              = gl.getUniformLocation(prog, "NormalMatrix");
        shProgram.iLightPosition             = gl.getUniformLocation(prog, "uLightPosition");

        shProgram.iDiffuseMap  = gl.getUniformLocation(prog, "uDiffuseMap");
        shProgram.iSpecularMap = gl.getUniformLocation(prog, "uSpecularMap");
        shProgram.iNormalMap   = gl.getUniformLocation(prog, "uNormalMap");

        // Завантаження 3 текстур
        diffuseTexture  = LoadTexture(gl, "textures/diffuse.png",  [200, 200, 200, 255]);
        specularTexture = LoadTexture(gl, "textures/specular.png", [128, 128, 128, 255]);
        normalTexture   = LoadTexture(gl, "textures/normal.png",   [128, 128, 255, 255]);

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

    animate();
}