// Browsers slow down timers in background tabs, but not in workers. This keeps
// new-order alerts on time while staff have another tab open.
setInterval(() => postMessage(0), 5000);
