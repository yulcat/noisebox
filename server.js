const express = require('express');
const path = require('path');
const app = express();
const PORT = 3460;

app.use(express.static(path.join(__dirname)));

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🎧 Noisebox running at http://localhost:${PORT}`);
});
