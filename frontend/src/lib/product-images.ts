// Prendas de muestra: la portada, el catálogo y la ficha comparten la misma foto.
export const DEMO_FEATURED = ["vestido-mariposa", "polo-dinosaurio", "polo-good-vibes", "conjunto-tiburon", "casaca-sweet-girl", "polo-gamer", "vestido-flores", "pantalon-cargo", "polera-osito", "polera-dinosaurio"];
export function productImage(product:{id:string;image?:string;imageUrl?:string|null}):string {
  if(product.imageUrl)return product.imageUrl;
  if(DEMO_FEATURED.includes(product.id))return `/products/floating/${product.id}.webp`;
  return `/landing/${product.image??"clothes"}.jpg`;
}
