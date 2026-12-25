// How badly two mixes clash: 0 is a perfect blend, higher is worse.
// One step on the Camelot wheel costs as much as a 3% tempo change.
const TEMPO_PERCENT_PER_KEY_STEP = 3

// Moving one number around the wheel, or swapping A and B, is one step.
const getKeySteps = (a, b) => {
    const distance = Math.abs(parseInt(a, 10) - parseInt(b, 10))
    const around = Math.min(distance, 12 - distance)
    return around + (a.slice(-1) === b.slice(-1) ? 0 : 1)
}

// Half and double time count as the same tempo, so 87 blends with 174.
const getTempoShift = (a, b) =>
    Math.min(...[0.5, 1, 2].map(ratio => Math.abs((b * ratio) / a - 1))) * 100

const getClash = (a, b) =>
    getKeySteps(a.key, b.key) +
    getTempoShift(a.bpm, b.bpm) / TEMPO_PERCENT_PER_KEY_STEP

module.exports = { getClash, getKeySteps, getTempoShift }
