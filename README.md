# Portfolio de Benjamín Cestac

## Comparar los modos de navegación

```sh
npm install --legacy-peer-deps
npx ng serve --port 4300
```

- Vertical, modo predeterminado. Abrí http://localhost:4300/.
- Horizontal, modo experimental. Abrí http://localhost:4300/?nav=horizontal. Podés entrar en una sección con una URL como http://localhost:4300/?nav=horizontal#work.
- El modo experimental usa el eje horizontal desde 1024 × 640 píxeles CSS y vuelve al eje vertical en ventanas más pequeñas o con la preferencia de movimiento reducido. Quitar el parámetro permite volver al modo predeterminado.

En el recorrido horizontal podés usar la rueda, el gesto lateral de trackpad o pantalla táctil, las flechas izquierda y derecha, la navbar o los puntos del indicador inferior. Abrí el detalle de un proyecto para recorrer sus etapas con el desplazamiento lateral o con el selector de etapas. Los controles del producto conservan su interacción local.

## Implementación

`ScrollService` conecta Lenis a un único contenedor horizontal nativo. El modo vertical conserva Lenis sobre la ventana y ScrollTrigger para las animaciones y las etapas verticales. Así la escena 3D consume el progreso real del eje activo desde una instancia compartida. En el modo horizontal, las demos usan CSS sticky y las historias avanzan con el desplazamiento del contenedor.

Para verificar la compilación de producción, ejecutá `npx ng build`.

La descarga de CV usa los PDF en `public/cv/` con los nombres configurados en `src/app/data/profile.data.ts`. Esos archivos se deben agregar al entorno antes de probar la descarga.
