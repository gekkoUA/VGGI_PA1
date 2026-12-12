function Model(name) {
    this.name = name;
    this.iVertexBuffer = gl.createBuffer();
    this.iNormalBuffer = gl.createBuffer();
    this.iIndexBuffer  = gl.createBuffer();
    this.count = 0;

    this.BufferData = function(data) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.iVertexBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.vertices), gl.STATIC_DRAW);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.iNormalBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.normals), gl.STATIC_DRAW);

        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.iIndexBuffer);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(data.indices), gl.STATIC_DRAW);

        this.count = data.indices.length;
    };

    this.Draw = function() {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.iVertexBuffer);
        gl.vertexAttribPointer(shProgram.iAttribVertex, 3, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(shProgram.iAttribVertex);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.iNormalBuffer);
        gl.vertexAttribPointer(shProgram.iAttribNormal, 3, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(shProgram.iAttribNormal);

        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.iIndexBuffer);
        gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
    };
}

function calculateArgument(u, v) {
    let cosU = Math.cos(u);
    let cosV = Math.cos(v);
    let denominator = 3 + 4 * cosU * cosV;

    if (Math.abs(denominator) > 0.0001) {
        let arg = -3 * (cosU + cosV) / denominator;
        return Math.max(-1, Math.min(1, arg));
    }
    return 0;
}

// Точка для однієї з 6 симетричних частин поверхні Неовіуса
function evaluatePatch(patchIndex, u, v) {
    let arg = calculateArgument(u, v);
    let w = Math.acos(arg);

    switch (patchIndex) {
        case 0: return [ u,  v,  w]; // zPos
        case 1: return [ u,  v, -w]; // zNeg
        case 2: return [ w,  u,  v]; // xPos
        case 3: return [-w,  u,  v]; // xNeg
        case 4: return [ v,  w,  u]; // yPos
        case 5: return [ v, -w,  u]; // yNeg
    }
}

// векторний добуток часткових похідних
function computeAnalyticNormal(patchIndex, u, v) {
    const eps = 1e-4;

    let pU1 = evaluatePatch(patchIndex, u - eps, v);
    let pU2 = evaluatePatch(patchIndex, u + eps, v);
    let pV1 = evaluatePatch(patchIndex, u, v - eps);
    let pV2 = evaluatePatch(patchIndex, u, v + eps);

    // Дотичні вектори dP/du та dP/dv
    let du = [pU2[0] - pU1[0], pU2[1] - pU1[1], pU2[2] - pU1[2]];
    let dv = [pV2[0] - pV1[0], pV2[1] - pV1[1], pV2[2] - pV1[2]];

    // Векторний добуток du x dv
    let nx = du[1] * dv[2] - du[2] * dv[1];
    let ny = du[2] * dv[0] - du[0] * dv[2];
    let nz = du[0] * dv[1] - du[1] * dv[0];

    let len = Math.hypot(nx, ny, nz);
    if (len < 1e-8) return [0, 0, 1];
    return [nx / len, ny / len, nz / len];
}

function CreateNeoviusSurfaceData(uSteps, vSteps) {
    let vertices = [];
    let normals  = [];
    let indices  = [];

    const min = -Math.PI / 2;
    const max =  Math.PI / 2;
    const rowLen = vSteps + 1;

    // Генеруємо всі 6 частин поверхні в єдині масиви VBO/IBO
    for (let patch = 0; patch < 6; patch++) {
        let baseVertex = vertices.length / 3;

        for (let i = 0; i <= uSteps; i++) {
            let u = min + (i / uSteps) * (max - min);
            for (let j = 0; j <= vSteps; j++) {
                let v = min + (j / vSteps) * (max - min);

                let pos = evaluatePatch(patch, u, v);
                let norm = computeAnalyticNormal(patch, u, v);

                vertices.push(pos[0], pos[1], pos[2]);
                normals.push(norm[0], norm[1], norm[2]);
            }
        }

        // Індекси для заповнених трикутників
        for (let i = 0; i < uSteps; i++) {
            for (let j = 0; j < vSteps; j++) {
                let a = baseVertex + i * rowLen + j;
                let b = baseVertex + (i + 1) * rowLen + j;
                let c = baseVertex + (i + 1) * rowLen + (j + 1);
                let d = baseVertex + i * rowLen + (j + 1);

                indices.push(a, b, d);
                indices.push(b, c, d);
            }
        }
    }

    return { vertices, normals, indices };
}