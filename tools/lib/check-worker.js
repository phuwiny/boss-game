/*
 * worker ของ tools/check-level.js: รับงานจำลอง { stageId, job } แล้วคืนเหตุการณ์ที่พิมพ์ { events } (หรือ { error })
 * ไม่ได้รันตรง ๆ — check-level.js เป็นคนสร้างผ่าน worker_threads
 */
'use strict';
const { parentPort } = require('worker_threads');
const { runStageJob } = require('../check-level.js');

parentPort.on('message', function (m) {
  try {
    parentPort.postMessage({ events: runStageJob(m.stageId, m.job) });
  } catch (e) {
    parentPort.postMessage({ error: (e && e.stack) || String(e) });
  }
});
