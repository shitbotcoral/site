var qrcode = function() {
  var qrcode = function(typeNumber, errorCorrectionLevel) {
    var PAD0 = 0xEC, PAD1 = 0x11, _typeNumber = typeNumber, _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
    var _modules = null, _moduleCount = 0, _dataCache = null, _dataList = [], _this = {};
    var makeImpl = function(test, maskPattern) {
      _moduleCount = _typeNumber * 4 + 17;
      _modules = new Array(_moduleCount);
      for (var row = 0; row < _moduleCount; row += 1) {
        _modules[row] = new Array(_moduleCount);
        for (var col = 0; col < _moduleCount; col += 1) _modules[row][col] = null;
      }
      setupPositionProbePattern(0, 0); setupPositionProbePattern(_moduleCount - 7, 0); setupPositionProbePattern(0, _moduleCount - 7);
      setupPositionAdjustPattern(); setupTimingPattern(); setupTypeInfo(test, maskPattern);
      if (_typeNumber >= 7) setupTypeNumber(test);
      if (_dataCache == null) _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
      mapData(_dataCache, maskPattern);
    };
    var setupPositionProbePattern = function(row, col) {
      for (var r = -1; r <= 7; r += 1) {
        if (row + r <= -1 || _moduleCount <= row + r) continue;
        for (var c = -1; c <= 7; c += 1) {
          if (col + c <= -1 || _moduleCount <= col + c) continue;
          _modules[row + r][col + c] = ((0 <= r && r <= 6 && (c == 0 || c == 6)) || (0 <= c && c <= 6 && (r == 0 || r == 6)) || (2 <= r && r <= 4 && 2 <= c && c <= 4));
        }
      }
    };
    var getBestMaskPattern = function() {
      var minLostPoint = 0, pattern = 0;
      for (var i = 0; i < 8; i += 1) {
        makeImpl(true, i);
        var lostPoint = QRUtil.getLostPoint(_this);
        if (i == 0 || minLostPoint > lostPoint) { minLostPoint = lostPoint; pattern = i; }
      }
      return pattern;
    };
    var setupTimingPattern = function() {
      for (var r = 8; r < _moduleCount - 8; r += 1) if (_modules[r][6] == null) _modules[r][6] = (r % 2 == 0);
      for (var c = 8; c < _moduleCount - 8; c += 1) if (_modules[6][c] == null) _modules[6][c] = (c % 2 == 0);
    };
    var setupPositionAdjustPattern = function() {
      var pos = QRUtil.getPatternPosition(_typeNumber);
      for (var i = 0; i < pos.length; i += 1) {
        for (var j = 0; j < pos.length; j += 1) {
          var row = pos[i], col = pos[j];
          if (_modules[row][col] != null) continue;
          for (var r = -2; r <= 2; r += 1) for (var c = -2; c <= 2; c += 1)
            _modules[row + r][col + c] = (r == -2 || r == 2 || c == -2 || c == 2 || (r == 0 && c == 0));
        }
      }
    };
    var setupTypeNumber = function(test) {
      var bits = QRUtil.getBCHTypeNumber(_typeNumber);
      for (var i = 0; i < 18; i += 1) _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = (!test && ((bits >> i) & 1) == 1);
      for (var i = 0; i < 18; i += 1) _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = (!test && ((bits >> i) & 1) == 1);
    };
    var setupTypeInfo = function(test, maskPattern) {
      var data = (_errorCorrectionLevel << 3) | maskPattern, bits = QRUtil.getBCHTypeInfo(data);
      for (var i = 0; i < 15; i += 1) {
        var mod = (!test && ((bits >> i) & 1) == 1);
        if (i < 6) _modules[i][8] = mod; else if (i < 8) _modules[i + 1][8] = mod; else _modules[_moduleCount - 15 + i][8] = mod;
      }
      for (var i = 0; i < 15; i += 1) {
        var mod = (!test && ((bits >> i) & 1) == 1);
        if (i < 8) _modules[8][_moduleCount - i - 1] = mod; else if (i < 9) _modules[8][15 - i - 1 + 1] = mod; else _modules[8][15 - i - 1] = mod;
      }
      _modules[_moduleCount - 8][8] = (!test);
    };
    var mapData = function(data, maskPattern) {
      var inc = -1, row = _moduleCount - 1, bitIndex = 7, byteIndex = 0, maskFunc = QRUtil.getMaskFunction(maskPattern);
      for (var col = _moduleCount - 1; col > 0; col -= 2) {
        if (col == 6) col -= 1;
        while (true) {
          for (var c = 0; c < 2; c += 1) {
            if (_modules[row][col - c] == null) {
              var dark = false;
              if (byteIndex < data.length) dark = (((data[byteIndex] >>> bitIndex) & 1) == 1);
              if (maskFunc(row, col - c)) dark = !dark;
              _modules[row][col - c] = dark; bitIndex -= 1;
              if (bitIndex == -1) { byteIndex += 1; bitIndex = 7; }
            }
          }
          row += inc;
          if (row < 0 || _moduleCount <= row) { row -= inc; inc = -inc; break; }
        }
      }
    };
    var createBytes = function(buffer, rsBlocks) {
      var offset = 0, maxDcCount = 0, maxEcCount = 0, dcdata = new Array(rsBlocks.length), ecdata = new Array(rsBlocks.length);
      for (var r = 0; r < rsBlocks.length; r += 1) {
        var dcCount = rsBlocks[r].dataCount, ecCount = rsBlocks[r].totalCount - dcCount;
        maxDcCount = Math.max(maxDcCount, dcCount); maxEcCount = Math.max(maxEcCount, ecCount);
        dcdata[r] = new Array(dcCount);
        for (var i = 0; i < dcdata[r].length; i += 1) dcdata[r][i] = 0xff & buffer.getBuffer()[i + offset];
        offset += dcCount;
        var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount), rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1), modPoly = rawPoly.mod(rsPoly);
        ecdata[r] = new Array(rsPoly.getLength() - 1);
        for (var i = 0; i < ecdata[r].length; i += 1) {
          var modIndex = i + modPoly.getLength() - ecdata[r].length;
          ecdata[r][i] = (modIndex >= 0) ? modPoly.getAt(modIndex) : 0;
        }
      }
      var totalCodeCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) totalCodeCount += rsBlocks[i].totalCount;
      var data = new Array(totalCodeCount), index = 0;
      for (var i = 0; i < maxDcCount; i += 1) for (var r = 0; r < rsBlocks.length; r += 1) if (i < dcdata[r].length) data[index++] = dcdata[r][i];
      for (var i = 0; i < maxEcCount; i += 1) for (var r = 0; r < rsBlocks.length; r += 1) if (i < ecdata[r].length) data[index++] = ecdata[r][i];
      return data;
    };
    var createData = function(typeNumber, errorCorrectionLevel, dataList) {
      var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectionLevel), buffer = qrBitBuffer();
      for (var i = 0; i < dataList.length; i += 1) {
        var data = dataList[i];
        buffer.put(data.getMode(), 4); buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber)); data.write(buffer);
      }
      var totalDataCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) totalDataCount += rsBlocks[i].dataCount;
      if (buffer.getLengthInBits() > totalDataCount * 8) throw 'code length overflow';
      if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) buffer.put(0, 4);
      while (buffer.getLengthInBits() % 8 != 0) buffer.putBit(false);
      while (true) {
        if (buffer.getLengthInBits() >= totalDataCount * 8) break; buffer.put(PAD0, 8);
        if (buffer.getLengthInBits() >= totalDataCount * 8) break; buffer.put(PAD1, 8);
      }
      return createBytes(buffer, rsBlocks);
    };
    _this.addData = function(data) { _dataList.push(qr8BitByte(data)); _dataCache = null; };
    _this.isDark = function(row, col) { return _modules[row][col]; };
    _this.getModuleCount = function() { return _moduleCount; };
    _this.make = function() {
      if (_typeNumber < 1) {
        for (var typeNumber = 1; typeNumber < 40; typeNumber++) {
          var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, _errorCorrectionLevel), buffer = qrBitBuffer();
          for (var i = 0; i < _dataList.length; i++) {
            var data = _dataList[i]; buffer.put(data.getMode(), 4); buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber)); data.write(buffer);
          }
          var totalDataCount = 0;
          for (var i = 0; i < rsBlocks.length; i++) totalDataCount += rsBlocks[i].dataCount;
          if (buffer.getLengthInBits() <= totalDataCount * 8) break;
        }
        _typeNumber = typeNumber;
      }
      makeImpl(false, getBestMaskPattern());
    };
    _this.createSvgTag = function(opts) {
      opts = opts || {};
      var cellSize = opts.cellSize || 4, margin = opts.margin || 0, size = _this.getModuleCount() * cellSize + margin * 2;
      var rect = 'l' + cellSize + ',0 0,' + cellSize + ' -' + cellSize + ',0 0,-' + cellSize + 'z ';
      var qrSvg = '<svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + ' ' + size + '" preserveAspectRatio="xMinYMin meet"><rect width="100%" height="100%" fill="white"/><path d="';
      for (var r = 0; r < _this.getModuleCount(); r += 1) {
        var mr = r * cellSize + margin;
        for (var c = 0; c < _this.getModuleCount(); c += 1) if (_this.isDark(r, c)) qrSvg += 'M' + (c * cellSize + margin) + ',' + mr + rect;
      }
      return qrSvg + '" stroke="transparent" fill="black"/></svg>';
    };
    return _this;
  };
  var QRErrorCorrectionLevel = { L: 1, M: 0, Q: 3, H: 2 };
  var QRUtil = function() {
    var PATTERN_POSITION_TABLE = [[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50],[6,30,54],[6,32,58],[6,34,62],[6,26,46,66],[6,26,48,70],[6,26,50,74],[6,30,54,78],[6,30,56,82],[6,30,58,86],[6,34,62,90],[6,28,50,72,94],[6,26,50,74,98],[6,30,54,78,102],[6,28,54,80,106],[6,32,58,84,110],[6,30,58,86,114],[6,34,62,90,118],[6,26,50,74,98,122],[6,30,54,78,102,126],[6,26,52,78,104,130],[6,30,56,82,108,134],[6,34,60,86,112,138],[6,30,58,86,114,142],[6,34,62,90,118,146],[6,30,54,78,102,126,150],[6,24,50,76,102,128,154],[6,28,54,80,106,132,158],[6,32,58,84,110,136,162],[6,26,54,82,110,138,166],[6,30,58,86,114,142,170]];
    var G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | 1, G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | 1, G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);
    var getBCHDigit = function(data) { var d = 0; while (data != 0) { d++; data >>>= 1; } return d; };
    return {
      getBCHTypeInfo: function(data) { var d = data << 10; while (getBCHDigit(d) - getBCHDigit(G15) >= 0) d ^= (G15 << (getBCHDigit(d) - getBCHDigit(G15))); return ((data << 10) | d) ^ G15_MASK; },
      getBCHTypeNumber: function(data) { var d = data << 12; while (getBCHDigit(d) - getBCHDigit(G18) >= 0) d ^= (G18 << (getBCHDigit(d) - getBCHDigit(G18))); return (data << 12) | d; },
      getPatternPosition: function(t) { return PATTERN_POSITION_TABLE[t - 1]; },
      getMaskFunction: function(p) {
        return [
          function(i,j){return(i+j)%2==0;}, function(i,j){return i%2==0;}, function(i,j){return j%3==0;}, function(i,j){return(i+j)%3==0;},
          function(i,j){return(Math.floor(i/2)+Math.floor(j/3))%2==0;}, function(i,j){return(i*j)%2+(i*j)%3==0;},
          function(i,j){return((i*j)%2+(i*j)%3)%2==0;}, function(i,j){return((i*j)%3+(i+j)%2)%2==0;}
        ][p];
      },
      getErrorCorrectPolynomial: function(len) { var a = qrPolynomial([1], 0); for (var i = 0; i < len; i++) a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0)); return a; },
      getLengthInBits: function(mode, type) { return type < 10 ? 8 : 16; },
      getLostPoint: function(qr) {
        var mc = qr.getModuleCount(), lp = 0, dc = 0;
        for (var r = 0; r < mc; r++) for (var c = 0; c < mc; c++) {
          var sc = 0, d = qr.isDark(r, c); if (d) dc++;
          for (var dr = -1; dr <= 1; dr++) for (var dc2 = -1; dc2 <= 1; dc2++) {
            if ((dr == 0 && dc2 == 0) || r + dr < 0 || mc <= r + dr || c + dc2 < 0 || mc <= c + dc2) continue;
            if (d == qr.isDark(r + dr, c + dc2)) sc++;
          }
          if (sc > 5) lp += (3 + sc - 5);
        }
        return lp + (Math.abs(100 * dc / mc / mc - 50) / 5) * 10;
      }
    };
  }();
  var QRMath = function() {
    var EXP = new Array(256), LOG = new Array(256);
    for (var i = 0; i < 8; i++) EXP[i] = 1 << i;
    for (var i = 8; i < 256; i++) EXP[i] = EXP[i - 4] ^ EXP[i - 5] ^ EXP[i - 6] ^ EXP[i - 8];
    for (var i = 0; i < 255; i++) LOG[EXP[i]] = i;
    return { glog: function(n) { return LOG[n]; }, gexp: function(n) { while (n < 0) n += 255; while (n >= 256) n -= 255; return EXP[n]; } };
  }();
  function qrPolynomial(num, shift) {
    var offset = 0; while (offset < num.length && num[offset] == 0) offset++;
    var _num = new Array(num.length - offset + shift);
    for (var i = 0; i < num.length - offset; i++) _num[i] = num[i + offset];
    var _this = {
      getAt: function(i) { return _num[i]; }, getLength: function() { return _num.length; },
      multiply: function(e) {
        var n = new Array(_this.getLength() + e.getLength() - 1);
        for (var i = 0; i < _this.getLength(); i++) for (var j = 0; j < e.getLength(); j++) n[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i)) + QRMath.glog(e.getAt(j)));
        return qrPolynomial(n, 0);
      },
      mod: function(e) {
        if (_this.getLength() - e.getLength() < 0) return _this;
        var ratio = QRMath.glog(_this.getAt(0)) - QRMath.glog(e.getAt(0)), n = _num.slice();
        for (var i = 0; i < e.getLength(); i++) n[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i)) + ratio);
        return qrPolynomial(n, 0).mod(e);
      }
    };
    return _this;
  }
  var QRRSBlock = function() {
    var T = [[1,26,19],[1,26,16],[1,26,13],[1,26,9],[1,44,34],[1,44,28],[1,44,22],[1,44,16],[1,70,55],[1,70,44],[2,35,17],[2,35,13],[1,100,80],[2,50,32],[2,50,24],[4,25,9],[1,134,108],[2,67,43],[2,33,15,2,34,16],[2,33,11,2,34,12],[2,86,68],[4,43,27],[4,43,19],[4,43,15],[2,98,78],[4,49,31],[2,32,14,4,33,15],[4,39,13,1,40,14],[2,121,97],[2,60,38,2,61,39],[4,40,18,2,41,19],[4,40,14,2,41,15],[2,146,116],[3,58,36,2,59,37],[4,36,16,4,37,17],[4,36,12,4,37,13],[2,86,68,2,87,69],[4,69,43,1,70,44],[6,43,19,2,44,20],[6,43,15,2,44,16],[4,101,81],[1,80,50,4,81,51],[4,50,22,4,51,23],[3,36,12,8,37,13],[2,116,92,2,117,93],[6,58,36,2,59,37],[4,46,20,6,47,21],[7,42,14,4,43,15],[4,133,107],[8,59,37,1,60,38],[8,44,20,4,45,21],[12,33,11,4,34,12],[3,145,115,1,146,116],[4,64,40,5,65,41],[11,36,16,5,37,17],[11,36,12,5,37,13],[5,109,87,1,110,88],[5,65,41,5,66,42],[5,54,24,7,55,25],[11,36,12,7,37,13],[5,122,98,1,123,99],[7,73,45,3,74,46],[15,43,19,2,44,20],[3,45,15,13,46,16]];
    return {
      getRSBlocks: function(tn, ecl) {
        var rb = T[(tn - 1) * 4 + [1,0,3,2].indexOf(ecl)] || [1, 134, 108], list = [];
        for (var i = 0; i < rb.length / 3; i++) for (var j = 0; j < rb[i * 3]; j++) list.push({ totalCount: rb[i * 3 + 1], dataCount: rb[i * 3 + 2] });
        return list;
      }
    };
  }();
  function qrBitBuffer() {
    var _b = [], _l = 0;
    return {
      getBuffer: function() { return _b; }, getLengthInBits: function() { return _l; },
      put: function(num, len) { for (var i = 0; i < len; i++) this.putBit(((num >>> (len - i - 1)) & 1) == 1); },
      putBit: function(bit) { var idx = Math.floor(_l / 8); if (_b.length <= idx) _b.push(0); if (bit) _b[idx] |= (0x80 >>> (_l % 8)); _l++; }
    };
  }
  function qr8BitByte(data) {
    var utf8 = unescape(encodeURIComponent(data)), bytes = [];
    for (var i = 0; i < utf8.length; i++) bytes.push(utf8.charCodeAt(i));
    return { getMode: function() { return 4; }, getLength: function() { return bytes.length; }, write: function(buf) { for (var i = 0; i < bytes.length; i++) buf.put(bytes[i], 8); } };
  }
  return qrcode;
}();
