function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function rand(min, max) {
  return Math.floor(min + Math.random() * (max - min));
}

module.exports = { sleep, rand };
