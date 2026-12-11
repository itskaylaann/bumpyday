// UI and camera sequencing for the requested pre-animation framing and reset.
const model = document.getElementById('model');
const normalTarget = '0.00045m 0.038m -0.0022m';
const revealTarget = '0.012m 0.073m -0.002m';
const normalRadius = 0.23;
const revealRadius = 0.46;
const statusText = document.getElementById('motion-status');
let sequence = 0;
let wide = false;
let preparing = false;
let featureActive = false;
const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
function selectGroup(group, selected) {
  document.querySelectorAll('button[data-group="' + group + '"]').forEach(button => {
    button.setAttribute('aria-pressed', String(button === selected));
  });
}
function perspectiveSelected() {
  selectGroup('view', document.querySelector('[data-view="perspective"]'));
}
function showStatus(message) { statusText.textContent = message; }
function configureCamera(angles, isWide) {
  model.cameraTarget = isWide ? revealTarget : normalTarget;
  model.fieldOfView = '35deg';
  setOrbit(angles + ' ' + (isWide ? revealRadius : normalRadius) + 'm');
}
async function prepareClip(name, token) {
  pauseAnimation();
  model.animationName = name;
  // Allow Model Viewer to switch its active animation before rewinding.
  await model.updateComplete;
  if (token !== sequence) return false;
  model.currentTime = 0;
  return true;
}
async function waitForCamera(radius, token) {
  const start = performance.now();
  // Wait until the interpolated camera reaches the wider framing.
  // The maximum orbit attribute permits this radius (default limits can clamp it).
  await nextFrame();
  while (token === sequence && performance.now() - start < 1800) {
    const orbit = model.getCameraOrbit();
    const target = model.getCameraTarget();
    const expected = wide ? [0.012,0.073,-0.002] : [0.00045,0.038,-0.0022];
    if (Math.abs(orbit.radius - radius) < 0.005 &&
        Math.abs(orbit.theta - Math.PI/6) < 0.03 &&
        Math.abs(orbit.phi - 75*Math.PI/180) < 0.03 &&
        Math.hypot(target.x-expected[0],target.y-expected[1],target.z-expected[2]) < 0.003) break;
    await nextFrame();
  }
  if (token !== sequence) return false;
  // Finish the transition before playback, even if smoothing took longer.
  model.jumpCameraToGoal();
  await nextFrame(); await nextFrame();
  return token === sequence;
}
async function playReveal() {
  if (!model.loaded) return;
  const token = ++sequence;
  clearFeature(); hideHotspots(true);
  wide = true; preparing = true;
  selectGroup('motion', document.querySelector('[data-wide-view]'));
  perspectiveSelected();
  showStatus('Framing the full movement…');
  if (!await prepareClip('animation 1', token)) return;
  configureCamera('30deg 75deg', true);
  if (!await waitForCamera(revealRadius, token)) return;
  preparing = false;
  // Original cheat-sheet playback function.
  Btn01();
  showStatus('Reveal playing · wide view');
}
async function playSpin() {
  if (!model.loaded) return;
  const token = ++sequence;
  clearFeature(); hideHotspots(true);
  wide = false; preparing = true;
  selectGroup('motion', document.querySelector('[data-restore-view]'));
  perspectiveSelected();
  showStatus('Returning to the product view…');
  if (!await prepareClip('animation 2', token)) return;
  configureCamera('30deg 75deg', false);
  if (!await waitForCamera(normalRadius, token)) return;
  preparing = false;
  Btn02();
  showStatus('Spin playing');
}
function stopMotion() {
  if (!model.loaded) return;
  ++sequence; preparing = false;
  pauseAnimation();
  selectGroup('motion', document.querySelector('.pause-button'));
  showStatus('Animation paused');
}
async function chooseView(angles) {
  if (!model.loaded) return;
  // Don't interrupt the automatic camera movement before a clip starts.
  if (preparing) { perspectiveSelected(); return; }
  if (featureActive) {
    const token = ++sequence;
    clearFeature(); wide = false;
    if (!await prepareClip('animation 2', token)) return;
    hideHotspots(false);
  }
  configureCamera(angles, wide);
}
async function resetExperience() {
  if (!model.loaded) return;
  const token = ++sequence;
  clearFeature();
  wide = false; preparing = false;
  selectGroup('motion', null);
  perspectiveSelected();
  if (!await prepareClip('animation 2', token)) return;
  configureCamera('30deg 75deg', false);
  hideHotspots(false);
  showStatus('View reset · ready to explore');
}
document.querySelectorAll('button[data-group]').forEach(button => {
  button.addEventListener('click', function () {
    if (button.dataset.group === 'motion') return; // Handled by playback functions.
    if (button.dataset.group === 'view' && preparing) return;
    selectGroup(button.dataset.group, button);
    if (button.dataset.themeOption) document.body.dataset.theme = button.dataset.themeOption;
  });
});

// Feature annotations and camera presets. Keep the original PDF functions intact.
const features = {
  banana: {number:'01', title:'Banana toggle', description:'The playful banana-shaped toggle at the top of the product.', orbit:'30deg 22deg 0.13m', target:'0.0005m 0.062m -0.002m', view:'top'},
  storage: {number:'02', title:'Bottle cap storage', description:'The removable base opens to reveal the compartment for keeping bottle caps.', orbit:'30deg 42deg 0.25m', target:'0.015m 0.078m -0.002m', view:null},
  opener: {number:'03', title:'Bottle opener', description:'The underside of the base houses the bottle opener. Look underneath to see the opening feature.', orbit:'0deg 180deg 0.15m', target:'0m 0.003m -0.002m', view:'bottom'}
};
function hideHotspots(hide) {
  model.classList.toggle('hotspots-hidden', hide);
  model.querySelectorAll('.feature-hotspot').forEach(button => {
    button.disabled = hide;
    button.tabIndex = hide ? -1 : 0;
  });
}
function clearFeature() {
  featureActive = false;
  document.getElementById('feature-card').hidden = true;
  document.querySelectorAll('[data-feature]').forEach(button => button.setAttribute('aria-pressed','false'));
}
async function inspectFeature(key) {
  if (!model.loaded || !features[key]) return;
  const f = features[key];
  const token = ++sequence;
  wide = false; preparing = false; featureActive = true;
  hideHotspots(true);
  selectGroup('motion', null);
  selectGroup('view', f.view ? document.querySelector('[data-view="' + f.view + '"]') : null);
  document.querySelectorAll('[data-feature]').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.feature === key)));
  // The existing Reveal clip is fully separated at 4 seconds. Inspect that pose without replaying the clip.
  if (!await prepareClip(key === 'storage' ? 'animation 1' : 'animation 2', token)) return;
  if (key === 'storage') model.currentTime = 4;
  model.cameraTarget = f.target;
  model.fieldOfView = '35deg';
  setOrbit(f.orbit);
  document.getElementById('feature-kicker').textContent = 'FEATURE / ' + f.number;
  document.getElementById('feature-title').textContent = f.title;
  document.getElementById('feature-description').textContent = f.description;
  document.getElementById('feature-card').hidden = false;
  showStatus('Inspecting · ' + f.title);
}
