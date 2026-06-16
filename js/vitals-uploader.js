/* MediCare Telemed — Vitals Feed Uploader (v12)
 * Reads a JSON vitals feed file (array of reading objects) and POSTs
 * one row at a time to php/iot_ingest.php on a fixed interval, to
 * mimic a wearable device pushing changing vital signs.
 *
 * Manual / typed-in vitals are intentionally NOT supported.
 */
(function (global) {
  function VitalsFeedUploader(opts) {
    this.patientId  = opts.patientId;
    this.apiBase    = (opts.apiBase || '').replace(/\/+$/, '');
    this.intervalMs = Math.max(1000, opts.intervalMs || 5000);
    this.deviceKey  = opts.deviceKey || 'feed-uploader-001';
    this.rows       = Array.isArray(opts.rows) ? opts.rows : [];
    this.loop       = opts.loop !== false;
    this.onSend     = opts.onSend  || function () {};
    this.onError    = opts.onError || function () {};
    this.onDone     = opts.onDone  || function () {};
    this._timer = null;
    this._i     = 0;
  }
  VitalsFeedUploader.prototype.start = function () {
    if (this._timer || !this.rows.length) return;
    var self = this;
    var tick = function () {
      if (self._i >= self.rows.length) {
        if (self.loop) self._i = 0;
        else { self.stop(); self.onDone(); return; }
      }
      var payload = Object.assign({
        patient_id: self.patientId,
        device_key: self.deviceKey,
        recorded_at: new Date().toISOString()
      }, self.rows[self._i++]);

      fetch(self.apiBase + '/php/iot_ingest.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Device-Key': self.deviceKey },
        body: JSON.stringify(payload),
        credentials: 'include'
      })
        .then(function (r) { return r.json().catch(function () { return {}; }); })
        .then(function (res) { self.onSend(payload, res); })
        .catch(function (e)  { self.onError(e); });
    };
    tick();
    this._timer = setInterval(tick, this.intervalMs);
  };
  VitalsFeedUploader.prototype.stop = function () {
    if (this._timer) { clearInterval(this._timer); this._timer = null; }
  };
  VitalsFeedUploader.prototype.reset = function () { this._i = 0; };

  /** Parse an uploaded file (JSON array, or CSV with a header row). */
  VitalsFeedUploader.parseFile = function (file) {
    return file.text().then(function (text) {
      var name = (file.name || '').toLowerCase();
      if (name.endsWith('.csv')) {
        var lines = text.split(/\r?\n/).filter(Boolean);
        var head  = lines.shift().split(',').map(function (s) { return s.trim(); });
        return lines.map(function (line) {
          var cells = line.split(',');
          var row = {};
          head.forEach(function (h, i) {
            var v = (cells[i] || '').trim();
            if (v === '') return;
            row[h] = isNaN(Number(v)) ? v : Number(v);
          });
          return row;
        });
      }
      var data = JSON.parse(text);
      if (!Array.isArray(data)) throw new Error('Vitals file must be a JSON array.');
      return data;
    });
  };

  global.VitalsFeedUploader = VitalsFeedUploader;
})(window);
