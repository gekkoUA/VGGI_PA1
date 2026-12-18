function Model(name) {
    this.name = name;
    const indexBuffer = gl.createBuffer();
    const attributes = [
        ['vertices', shProgram.iAttribVertex, 3],
        ['normals', shProgram.iAttribNormal, 3],
        ['tangents', shProgram.iAttribTangent, 4],
        ['texCoords', shProgram.iAttribTexCoord, 2]
    ].map(([key, location, size]) => ({key, location, size, buffer: gl.createBuffer()}));

    this.BufferData = function(data) {
        for (const a of attributes) {
            a.used = !!data[a.key];
            if (!a.used) continue;
            gl.bindBuffer(gl.ARRAY_BUFFER, a.buffer);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data[a.key]), gl.STATIC_DRAW);
        }
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(data.indices), gl.STATIC_DRAW);
        this.count = data.indices.length;
    };

    this.Draw = function() {
        for (const a of attributes) {
            if (!a.used) {
                // The unlit sphere needs neither a UV nor a tangent buffer.
                gl.disableVertexAttribArray(a.location);
                gl.vertexAttrib4f(a.location, 1, 0, 0, 1);
                continue;
            }
            gl.bindBuffer(gl.ARRAY_BUFFER, a.buffer);
            gl.vertexAttribPointer(a.location, a.size, gl.FLOAT, false, 0, 0);
            gl.enableVertexAttribArray(a.location);
        }
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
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

// Six coordinate patches of the PA1 surface.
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


// Variant 5: every incident triangle has the same weight.
function facetAverageNormals(vertices, indices) {
    const sums = new Array(vertices.length).fill(0);
    for (let i = 0; i < indices.length; i += 3) {
        const a = indices[i] * 3, b = indices[i+1] * 3, c = indices[i+2] * 3;
        const ux = vertices[b] - vertices[a];
        const uy = vertices[b+1] - vertices[a+1];
        const uz = vertices[b+2] - vertices[a+2];
        const vx = vertices[c] - vertices[a];
        const vy = vertices[c+1] - vertices[a+1];
        const vz = vertices[c+2] - vertices[a+2];
        const nx = uy*vz - uz*vy;
        const ny = uz*vx - ux*vz;
        const nz = ux*vy - uy*vx;
        const length = Math.hypot(nx, ny, nz);
        if (length < 1e-12) continue;
        // Normalize BEFORE accumulation to remove the area factor.
        for (const k of [a, b, c]) {
            sums[k]   += nx / length;
            sums[k+1] += ny / length;
            sums[k+2] += nz / length;
        }
    }
    for (let k = 0; k < sums.length; k += 3) {
        const length = Math.hypot(sums[k], sums[k+1], sums[k+2]);
        if (length < 1e-12) throw new Error("Undefined vertex normal");
        for (let j = 0; j < 3; j++) sums[k+j] /= length;
    }
    return sums;
}

function CreateNeoviusSurfaceData(uSteps, vSteps) {
    const vertices = [], indices = [];
    const corners = new Map();
    const sourceIds = [], texCoords = [], tangents = [];
    const row = vSteps + 1;
    for (let patch = 0; patch < 6; patch++) {
        const grid = [];
        for (let i = 0; i <= uSteps; i++) {
            const u = Math.PI * (i / uSteps - 0.5);
            for (let j = 0; j <= vSteps; j++) {
                const v = Math.PI * (j / vSteps - 0.5);
                const pos = evaluatePatch(patch, u, v);
                let id = vertices.length / 3;
                // The three patches meeting at each corner share one vertex.
                if ((i === 0 || i === uSteps) && (j === 0 || j === vSteps)) {
                    const key = pos.map(Math.sign).join(',');
                    if (corners.has(key)) id = corners.get(key);
                    else corners.set(key, id);
                }
                if (id === vertices.length / 3) vertices.push(...pos);
                // One geometric vertex can have several UVs at patch boundaries.
                grid.push(sourceIds.length);
                sourceIds.push(id);
                texCoords.push(i / uSteps, j / vSteps);
                const h = 1e-5;
                const left = evaluatePatch(patch, Math.max(-Math.PI/2, u-h), v);
                const right = evaluatePatch(patch, Math.min(Math.PI/2, u+h), v);
                const d = right.map((x,k) => x - left[k]);
                const len = Math.hypot(...d);
                // Increasing U gives T. Reflections reverse the UV handedness.
                tangents.push(d[0]/len, d[1]/len, d[2]/len, patch % 2 ? -1 : 1);
            }
        }
        for (let i = 0; i < uSteps; i++) {
            for (let j = 0; j < vSteps; j++) {
                const k = i * row + j;
                const a = grid[k], b = grid[k+row], c = grid[k+row+1], d = grid[k+1];
                // Reverse winding on the reflected patches.
                if (patch % 2 === 0) indices.push(a,b,d, b,c,d);
                else indices.push(a,d,b, b,d,c);
            }
        }
    }
    // Average on the welded PA2 mesh before splitting UV seams.
    const normals = facetAverageNormals(vertices, indices.map(k => sourceIds[k]));
    const positions = [], splitNormals = [];
    for (const id of sourceIds) {
        const k = id * 3;
        positions.push(vertices[k], vertices[k+1], vertices[k+2]);
        splitNormals.push(normals[k], normals[k+1], normals[k+2]);
    }
    return {vertices: positions, normals: splitNormals, indices, tangents, texCoords};
}

// Local coordinates relative to the point light.
function createLightSphere() {
    const vertices = [], normals = [], indices = [];
    for (let i = 0; i <= 16; i++) {
        const t = Math.PI * i / 16;
        for (let j = 0; j <= 24; j++) {
            const a = 2 * Math.PI * j / 24;
            const n = [Math.sin(t)*Math.cos(a), Math.cos(t), Math.sin(t)*Math.sin(a)];
            normals.push(...n);
            vertices.push(...n.map(x => 0.16*x));
            const k = i*25+j;
            if (i < 16 && j < 24) {
                if (i > 0) indices.push(k,k+1,k+25);
                if (i < 15) indices.push(k+1,k+26,k+25);
            }
        }
    }
    return {vertices, normals, indices};
}
