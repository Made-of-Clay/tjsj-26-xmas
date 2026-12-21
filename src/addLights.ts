import { AmbientLight, DirectionalLight, DirectionalLightHelper } from 'three';
import { config } from './config';
import { getGui } from './getGui';
import { getScene } from './getScene';
import { isCompactDevice } from './helpers/responsiveness';

export interface Lights {
    moonLight: DirectionalLight;
    setMoonIntensity(value: number): void;
}

export function addLights(): Lights {
    const gui = getGui();
    const lightsFolder = gui.addFolder('Lights');
    const { ambientColor, ambientIntensity, moonColor, moonIntensity, moonPosition } =
        config.lighting;

    const ambientLight = new AmbientLight(ambientColor, ambientIntensity);
    lightsFolder.add(ambientLight, 'intensity', 0, 2, 0.05).name('Ambient Intensity');

    const moonLight = new DirectionalLight(moonColor, moonIntensity);
    moonLight.position.set(...moonPosition);
    moonLight.target.position.set(0, 0, 0);
    moonLight.castShadow = true;
    const shadowSize = isCompactDevice()
        ? config.performance.compactShadowMapSize
        : Math.min(config.lighting.shadowMapSize, 1024);
    moonLight.shadow.mapSize.set(shadowSize, shadowSize);
    moonLight.shadow.camera.near = 0.5;
    moonLight.shadow.camera.far = 45;
    moonLight.shadow.camera.left = -config.lighting.shadowExtent;
    moonLight.shadow.camera.right = config.lighting.shadowExtent;
    moonLight.shadow.camera.top = config.lighting.shadowExtent;
    moonLight.shadow.camera.bottom = -config.lighting.shadowExtent;
    moonLight.shadow.bias = -0.0004;
    moonLight.shadow.normalBias = 0.02;
    moonLight.shadow.radius = 3;

    lightsFolder.add(moonLight, 'intensity', 0, 3, 0.05).name('Moon Intensity');
    lightsFolder.add(moonLight, 'visible').name('Moon Light');

    const moonHelper = new DirectionalLightHelper(moonLight, 3, 'orange');
    moonHelper.visible = false;
    lightsFolder.add(moonHelper, 'visible').name('Moon Helper');

    const lampFolder = gui.addFolder('Lamp Light');
    const lampLight = config.vfx.lampLight;
    lampFolder.add(lampLight, 'intensity', 0, 4, 0.05).name('Intensity');
    lampFolder.add(lampLight, 'distance', 0.5, 6, 0.1).name('Distance');
    lampFolder.add(lampLight, 'decay', 0, 3, 0.05).name('Decay');
    lampFolder.add(lampLight, 'height', 0.2, 2, 0.05).name('Height');
    lampFolder.add(lampLight, 'fadeIn', 0, 2, 0.05).name('Fade-in (s)');
    lampFolder.addColor(lampLight, 'color').name('Color');

    const scene = getScene();
    scene.add(ambientLight, moonLight, moonLight.target, moonHelper);

    return {
        moonLight,
        setMoonIntensity(value: number) {
            moonLight.intensity = value;
        },
    };
}
