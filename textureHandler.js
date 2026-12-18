function initMaps(gl, program) {
    let pending = 3;
    const status = document.getElementById('message');
    status.textContent = 'Loading textures…';
    return ['Diffuse', 'Specular', 'Normal'].map((name, unit) => {
        const texture = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        const pixel = name === 'Normal' ? [128,128,255,255] : [190,190,190,255];
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA,
                      gl.UNSIGNED_BYTE, new Uint8Array(pixel));
        gl.uniform1i(gl.getUniformLocation(program, 'u' + name + 'Map'), unit);
        const image = new Image();
        const fail = () => {
            status.textContent = 'Cannot load ' + name + ' map. Open index.html with Live Server.';
        };
        image.onerror = fail;
        image.onload = () => {
            try {
                gl.activeTexture(gl.TEXTURE0 + unit);
                gl.bindTexture(gl.TEXTURE_2D, texture);
                gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
                gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                // The supplied PNGs are all 1024 by 512.
                gl.generateMipmap(gl.TEXTURE_2D);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
                if (gl.getError() !== gl.NO_ERROR) return fail();
                if (--pending === 0) {
                    status.textContent = '3 / 3 textures loaded';
                    document.getElementById('save').disabled = false;
                }
            } catch (error) { fail(); }
        };
        image.src = 'textures/' + name.toLowerCase() + '.png';
        return {texture, checkbox: document.getElementById(name),
                enabled: gl.getUniformLocation(program, 'uUse' + name)};
    });
}
