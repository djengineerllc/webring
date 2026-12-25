const { getRandom, getSource, redirect } = require('./common/utils')

exports.handler = (event, context, callback) =>
    callback(null, redirect(getRandom(getSource(event))))
