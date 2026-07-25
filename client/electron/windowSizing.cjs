const preferredMainWindow = Object.freeze({
  width: 1440,
  height: 920,
  minWidth: 1040,
  minHeight: 720,
});

function fitMainWindowToWorkArea(workAreaSize) {
  return {
    width: Math.min(preferredMainWindow.width, workAreaSize.width),
    height: Math.min(preferredMainWindow.height, workAreaSize.height),
    minWidth: Math.min(preferredMainWindow.minWidth, workAreaSize.width),
    minHeight: Math.min(preferredMainWindow.minHeight, workAreaSize.height),
  };
}

module.exports = {
  fitMainWindowToWorkArea,
};
