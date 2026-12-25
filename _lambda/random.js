const { getSource, redirect, ring } = require('./common/utils')

exports.handler = (event, context, callback) =>
    callback(null, redirect(ring.getRandom(getSource(event))))
