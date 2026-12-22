// Fetches, decodes and flips one photo off the main thread; replies with a transferable ImageBitmap.
// (On the main thread createImageBitmap still does its flip there: 60–130 ms a photo on a slow phone.)
self.onmessage = async ({ data: { id, url } }) => {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(res.status);
    const bmp = await createImageBitmap(await res.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none' });
    self.postMessage({ id, bmp }, [bmp]);
  } catch (e) { self.postMessage({ id }); }
};
