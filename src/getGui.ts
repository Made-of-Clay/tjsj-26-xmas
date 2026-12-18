import GUI from 'lil-gui';

let gui: GUI;

export function getGui() {
    if (!gui) {
        gui = new GUI({ title: '🐞 Debug GUI', width: 300 });
        if (!new URLSearchParams(window.location.search).has('debug')) gui.hide();
    }

    return gui;
}
