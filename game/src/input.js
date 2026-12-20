// Keyboard and mouse controls. Mouse steering is opt-in (hold the button
// or press T to toggle) so the pointer stays free for the menus.

export function createInput(canvas) {
  const keys = new Set();
  const input = {
    keys, mouseSteer: false, mouseX: 0.5, mouseY: 0.5,
    pressed: new Set(), wheelThrottle: 0,
    controls() {
      let pitch = 0, roll = 0, throttleDelta = this.wheelThrottle;
      this.wheelThrottle = 0;
      if (keys.has('ArrowUp') || keys.has('KeyW')) pitch -= 1;   // push: nose down
      if (keys.has('ArrowDown') || keys.has('KeyS')) pitch += 1; // pull: nose up
      if (keys.has('ArrowLeft') || keys.has('KeyA')) roll -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) roll += 1;
      if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Equal')) throttleDelta += 1;
      if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('Minus')) throttleDelta -= 1;
      if (this.mouseSteer && pitch === 0 && roll === 0) {
        roll = clampDead(this.mouseX - 0.5) * 2.4;
        pitch = clampDead(this.mouseY - 0.5) * 2.0;
      }
      return {
        pitch: Math.max(-1, Math.min(1, pitch)),
        roll: Math.max(-1, Math.min(1, roll)),
        throttleDelta, brake: keys.has('Space'),
      };
    },
    takePress(code) {
      if (!this.pressed.has(code)) return false;
      this.pressed.delete(code);
      return true;
    },
  };
  const clampDead = (v) => (Math.abs(v) < 0.04 ? 0 : v);

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat) input.pressed.add(e.code);
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - r.left) / r.width;
    input.mouseY = (e.clientY - r.top) / r.height;
  });
  canvas.addEventListener('mousedown', () => { input.mouseSteer = true; });
  window.addEventListener('mouseup', () => { input.mouseSteer = false; });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    input.wheelThrottle += e.deltaY < 0 ? 0.55 : -0.55;
  }, { passive: false });
  return input;
}
