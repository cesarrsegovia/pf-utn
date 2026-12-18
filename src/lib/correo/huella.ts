import type { AdjuntoCorreo } from "@/lib/mailer";

/**
 * Huella de la marca SIGCAN para el encabezado de los correos: el mismo ícono `PawPrint`
 * de la barra lateral, en lila calafate. Va como PNG embebido (cid) porque los clientes de
 * correo no muestran SVG y así no depende de un servidor público. Se dibuja a 22 px (2x).
 */

/** Identificador con el que la plantilla referencia la imagen: `<img src="cid:huella@sigcan">`. */
export const CID_HUELLA = "huella@sigcan";

/** PNG 44×44 generado a partir del SVG de lucide `paw-print` (trazo #b9a2e6). */
const HUELLA_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAACwAAAAsCAMAAAApWqozAAAB6VBMVEVMaXGqqv////+5ouW4ouW4oeW5oeW2o+a7pei5oeawnOu5oeW5oua4ouW2o+y2o+OymeW5oeW5oea7qu66o+i6oea4oeXGquK0peG5oeW5oea6o+W5oeV/f/+5oue5oeW3n+e5ouW5ouW4oeW4oua5ouW5oubMmf+5oea4ouK5oeW5ouW7oeW4oeW4ouS5oua4oea4oeW5oua5oeW4ouW4ouW4nuS5oea/v/+7oeS4oea4ouW7pOi/n9+5oua8oOK4oeS5oua5oea4oua2oOm4oeW4oea3o+q5oue5ouW4oOe5ouW4oeW5oua4ouW3oeS6oue4oeS5oua5oua5oua5oua5oee/qum5oOa5oua4oua0n+m7oeS6o+S5oea5oua4oeW4ouW5oOa3oeS3o+e5oeW4oeW5oea5ouS6o+S4ouW5oeW4oeW2nea4oea4oeW4oea5oua5ouW3oea4ouW4m+K4oua4n+W5oea4oua5oea4ouW4ouW5oOa4oee5ouW4oeW5oua4oua4ouW5oea4oua4oea4oeW4oea5oOW3o+S4oua3o+e4ouW4oeW5ouW5oua5oeW4oua4ouW4ouW5oue5oue5oea4ouS6oeW5ouW5oeW4oeW2oOO6oea5oue4ouW4oea5oubx2U4DAAAAonRSTlMAAwH9d/6AKiL5DfFx+g4cCvyIDzg/eAkRqeN64AIWliCt8vDv6nwF7iS0oh77OvV7vZK/qkUdkwQT2rUtCO0bV9HQdCPI5RkLY0HUlJrLRFVih6W7nXUMVMa4GCZDfbCOUEk5S6Hdr1hOgsrTFXNlkPh2aMESfyhy4ZmVtj5MhJ9mSIqez5voiVEn90CY0tzii8Nbo2AsxWFHgebHLjRrbKaOkKM3AAAACXBIWXMAAD2EAAA9hAHVrK90AAACa0lEQVQ4y62Vd3vaMBDGhSlhBAg7BVICGUDSJM1u0mbv1TSze++9926T7r330iftK9kuxgbs52nvD93p7mdbOp3OhPyjjMUMo58mvXRkymEEXZWgXMqGDMBOKslHky5rqqDUkpgqBv1YF7aCKidkAqpZF/4MapwQD9RqXXgU1De/8AXqmP4GJ4FVfMXg7WLT776FhbkP+eCAV8rGHJsl7cy0R/PRb6tY3PK8G/asnMf3+eiS12+G3z1jlr8SXDqNoWql7vo3AptPpX5DHTF0mgFCfkCFdOEZUL8I+Ql1PivQueXKClHuHvBLvriFUtfiogv7faJAbfNyxniqtgVF9wbZU65gjxZTlRzm23dMi7Pjiupus1ONrKthkY5kNaXV0Y4M6x9B8GEoMGRjYt0ZesHpi2LN9vZmFfY5hO6fVN6W2TVw7c6ZoQHsuUZVIYwO5mA3mymtVTvHAd/IVEBKtuLw+zT39gQy6BbJcJrah9tE/3ZVHkWJwruPGUFehdRym7sFJPmQKVcRnYZ2X5VyabnH/WGYg2q4C84k9CboV3suYOzn/v3suSKP9poXQbdi7e1EaMG0kweW2Wd6HtXlgrdSGoFawtTGA54mviqXU9DC16D7SF2E0rOlYqT7jJnjBwUNPMMb31MMrX9jl5t54Tk1MFkvZaOyRLFIByteV7sSvsSMmEiX3cxOwAPlUTZkvtOXmG5qVPdrNzpoj7QL0gh4b6ELuhbALtGMoejrCzYLK3JiPsVOfke/fhtlr6Yvr/tq69n244Xh0hbFFb+l11Y8d2Q2MmHgB9QQxumYBwbdxv6DwqhtjPwH+QOFAR/DU9BguAAAAABJRU5ErkJggg==";

/** Adjunto listo para `Correo.adjuntos`. */
export const ADJUNTO_HUELLA: AdjuntoCorreo = {
  nombre: "sigcan-huella.png",
  contenido: Buffer.from(HUELLA_PNG_BASE64, "base64"),
  tipo: "image/png",
  cid: CID_HUELLA,
};
