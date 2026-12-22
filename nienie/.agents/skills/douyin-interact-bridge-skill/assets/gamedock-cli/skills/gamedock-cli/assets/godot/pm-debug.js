// Internal bridge bundled into the GDScript runtime. Callbacks run synchronously on the game thread.
const debug = globalThis.GD_DEBUG;
const invoke = (callback, ...args) => {
  const result = {};
  callback(...args, result);
  return result.json;
};
globalThis.PM_Godot = {
  stage: (name, json) => debug.stage(name, JSON.parse(json)),
  event: (name, json) => debug.event(name, JSON.parse(json)),
  counter: (name, value) => debug.counter(name, value),
  reportMetrics(json) {
    const { frame, monitors } = JSON.parse(json);
    for (const [name, value] of Object.entries(frame)) debug.counter(`godot.frame.${name}`, value);
    for (const [name, value] of Object.entries(monitors)) debug.counter(`godot.${name}`, value);
  },
  diagnosisBegin: () => debug.diagnosis.begin(),
  diagnosisEnd: () => debug.diagnosis.end(),
  taskBegin: (name, json) => debug.task.begin(name, JSON.parse(json)),
  taskEnd: (name) => debug.task.end(name),
  registerCommands(category, register) {
    debug.registerCommandsRaw(category, (builder) =>
      register({
        addCmd(cmd, callback, desc) {
          builder.addCmd(cmd, (json) => invoke(callback, json), desc);
        },
      }),
    );
  },
  unregisterCommands: (category) => debug.unregisterCommands(category),
  registerStatesCapture(name, callback) {
    debug.registerStatesCapture(name, () => JSON.parse(invoke(callback)));
  },
  unregisterStatesCapture: (name) => debug.unregisterStatesCapture(name),
};
