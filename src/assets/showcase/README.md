# Showcase pictures

Put the pictures for the bottom of a fabric's view here (.jpg, .jpeg, .png or .webp), then name
them in `src/lib/showcase/fabrics.js`:

```js
pictures: [
  { image: 'my-photo.jpg', caption: 'What the picture shows' },
],
```

`show` in the same entry says how many sit side by side. More pictures than that become a
carousel. About 1200 pixels on the long edge is plenty.
