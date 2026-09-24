// Runs before the renderer bundle: the bundle was built with webpack's
// dynamic public path plugin and expects this global to exist.
// All viewer assets live on the same origin at "/", so that is the public path.
window.externalPublicPath = '/'
