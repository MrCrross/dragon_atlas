export function habitatPicture(type: string, level: number) {
  return type.startsWith('home-')
    ? 'assets/settlement/habitats/' + type + '.webp'
    : 'assets/settlement/' + type + '-' + Math.min(3, level) + '.webp';
}
