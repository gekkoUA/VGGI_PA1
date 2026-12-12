function Model(name) {
    this.name = name;
    this.iVertexBuffer   = gl.createBuffer();
    this.iNormalBuffer   = gl.createBuffer();
    this.iTangentBuffer  = gl.createBuffer();
    this.iTexCoordBuffer = gl.createBuffer();
    this.iIndexBuffer    = gl.createBuffer();
    this.count = 0;

    this.BufferData = function(data) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.iVertexBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.vertices), gl.STATIC_DRAW);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.iNormalBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.normals), gl.STATIC_DRAW);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.iTangentBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.tangents), gl.STATIC_DRAW);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.iTexCoordBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.texCoords), gl.STATIC_DRAW);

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

        gl.bindBuffer(gl.ARRAY_BUFFER, this.iTangentBuffer);
        gl.vertexAttribPointer(shProgram.iAttribTangent, 3, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(shProgram.iAttribTangent);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.iTexCoordBuffer);
        gl.vertexAttribPointer(shProgram.iAttribTexCoord, 2, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(shProgram.iAttribTexCoord);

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

function evaluatePatch(patchIndex, u, v) {
    let arg = calculateArgument(u, v);
    let w = Math.acos(arg);

    switch (patchIndex) {
        case 0: return [ u,  v,  w];
        case 1: return [ u,  v, -w];
        case 2: return [ w,  u,  v];
        case 3: return [-w,  u,  v];
        case 4: return [ v,  w,  u];
        case 5: return [ v, -w,  u];
    }
}

// Обчислення аналітичної нормалі та дотичної
function computeNormalAndTangent(patchIndex, u, v) {
    const eps = 1e-4;

    let pU1 = evaluatePatch(patchIndex, u - eps, v);
    let pU2 = evaluatePatch(patchIndex, u + eps, v);
    let pV1 = evaluatePatch(patchIndex, u, v - eps);
    let pV2 = evaluatePatch(patchIndex, u, v + eps);

    // Дотичні вектори dP/du та dP/dv
    let du = [pU2[0] - pU1[0], pU2[1] - pU1[1], pU2[2] - pU1[2]];
    let dv = [pV2[0] - pV1[0], pV2[1] - pV1[1], pV2[2] - pV1[2]];

    // Нормалізований вектор дотичної
    let tLen = Math.hypot(du[0], du[1], du[2]);
    let tangent = tLen > 1e-8 ? [du[0] / tLen, du[1] / tLen, du[2] / tLen] : [1, 0, 0];

    // Векторний добуток du x dv
    let nx = du[1] * dv[2] - du[2] * dv[1];
    let ny = du[2] * dv[0] - du[0] * dv[2];
    let nz = du[0] * dv[1] - du[1] * dv[0];

    let nLen = Math.hypot(nx, ny, nz);
    let normal = nLen > 1e-8 ? [nx / nLen, ny / nLen, nz / nLen] : [0, 0, 1];

    return { normal, tangent };
}

function CreateNeoviusSurfaceData(uSteps, vSteps) {
    let vertices  = [];
    let normals   = [];
    let tangents  = [];
    let texCoords = [];
    let indices   = [];

    const min = -Math.PI / 2;
    const max =  Math.PI / 2;
    const rowLen = vSteps + 1;

    for (let patch = 0; patch < 6; patch++) {
        let baseVertex = vertices.length / 3;

        for (let i = 0; i <= uSteps; i++) {
            let s = i / uSteps;
            let u = min + s * (max - min);

            for (let j = 0; j <= vSteps; j++) {
                let t = j / vSteps;
                let v = min + t * (max - min);

                let pos = evaluatePatch(patch, u, v);
                let nt  = computeNormalAndTangent(patch, u, v);

                vertices.push(pos[0], pos[1], pos[2]);
                normals.push(nt.normal[0], nt.normal[1], nt.normal[2]);
                tangents.push(nt.tangent[0], nt.tangent[1], nt.tangent[2]);
                texCoords.push(s, t);
            }
        }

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

    return { vertices, normals, tangents, texCoords, indices };
}