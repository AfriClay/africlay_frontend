import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CatalogImage } from '../ui/CatalogImage';
import { theme } from '../../theme';
import { RatingBadge } from '../ui/RatingBadge';
import { Product } from '../../types/product';
import { formatCurrency } from '../../utils/formatCurrency';
import { priceUnitSuffix } from '../../utils/priceUnit';
import { useResponsiveLayout } from '../../contexts/ResponsiveLayoutContext';

interface ProductCardProps {
  product: Product;
  marketplace?: boolean;
  onPress: () => void;
  layout?: 'horizontal' | 'grid' | 'compact';
}

export const ProductCard: React.FC<ProductCardProps> = React.memo(({ product, onPress, layout = 'horizontal', marketplace = false }) => {
  const { isExpanded } = useResponsiveLayout();
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const cardDescription = product.description.trim().replace(/\s+/g, ' ');
  return (
  <View style={[styles.root, marketplace && styles.marketplaceRoot, layout === 'grid' ? styles.gridRoot : null, layout === 'compact' ? styles.compactRoot : null]}>
  <Pressable onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)} style={({ pressed }) => [styles.pressable, layout === 'compact' && styles.compactPressable, (focused || hovered) && { backgroundColor: theme.colors.primary.tint }, pressed && { opacity: 0.9 }]} onPress={onPress} accessibilityRole="button" accessibilityLabel={`View ${product.name}`}>
    <CatalogImage uri={product.images[0]} label={product.imageRecords?.[0]?.altText || product.name} contentFit={layout === 'grid' ? 'contain' : 'cover'}
      style={[styles.image, layout === 'grid' && styles.gridImage, isExpanded && layout === 'grid' && { height: undefined, aspectRatio: 1.2 }, layout === 'compact' ? styles.compactImage : null]} />
    <View style={[styles.content, layout === 'grid' && styles.gridContent, layout === 'compact' ? styles.compactContent : null]}>
      <Text numberOfLines={2} ellipsizeMode="tail" style={[styles.name, marketplace && styles.marketplaceName, layout === 'grid' && styles.gridName]}>{product.name}</Text>
      {layout === 'grid' && cardDescription ? <Text numberOfLines={1} ellipsizeMode="tail" style={styles.cardDescription}>{cardDescription}</Text> : null}
      {product.reviewCount > 0 ? <RatingBadge rating={product.rating} reviewCount={product.reviewCount} />
        : (product.demoReviewCount ?? 0) > 0 ? <RatingBadge rating={product.demoRating ?? 0} reviewCount={product.demoReviewCount} sample /> : null}
      <Text style={[styles.price, marketplace && styles.marketplacePrice, layout === 'grid' && styles.gridPrice]}>{product.priceOptions?.length ? 'From ' : ''}{formatCurrency(product.price, product.currency)}{priceUnitSuffix(product.priceUnit)}</Text>
    </View>
  </Pressable>
  </View>
);
});

const styles = StyleSheet.create({
  marketplaceRoot: { borderRadius: theme.radii.md, borderWidth: 1, borderColor: theme.colors.border, elevation: 0, shadowOpacity: 0 },
  marketplaceName: { ...theme.typography.marketplace.body, fontWeight: 'normal' },
  marketplacePrice: { ...theme.typography.marketplace.heading, color: theme.colors.primary.dark, fontWeight: 'normal' },
  pressable: { width: '100%', flex: 1 },
  compactPressable: { flexDirection: 'row' },
  root: {
    width: 168,
    borderRadius: theme.radii.lg,
    backgroundColor: theme.colors.white,
    overflow: 'hidden',
    ...theme.shadows.sm,
    marginRight: theme.spacing.md,
  },
  gridRoot: {
    width: '100%',
    marginRight: 0,
  },
  compactRoot: {
    width: '100%',
    minHeight: 96,
    marginRight: 0,
    flexDirection: 'row',
  },
  image: {
    width: '100%',
    height: 140,
  },
  gridImage: { backgroundColor: theme.colors.white },
  compactImage: {
    width: 96,
    height: 96,
  },
  content: {
    padding: theme.spacing.md,
  },
  gridContent: {
    minHeight: 124,
  },
  gridName: { minHeight: 0, marginBottom: theme.spacing.sm },
  cardDescription: {
    color: theme.colors.muted,
    fontSize: theme.typography.small.fontSize,
    marginBottom: theme.spacing.xs,
  },
  gridPrice: { marginTop: theme.spacing.xs },
  compactContent: {
    flex: 1,
    justifyContent: 'center',
  },
  name: {
    color: theme.colors.ink,
    fontSize: theme.typography.body.fontSize,
    fontWeight: '700',
    marginBottom: 2,
    minHeight: 40,
  },
  price: {
    color: theme.colors.secondary.dark,
    fontSize: theme.typography.body.fontSize,
    fontWeight: '700',
    marginBottom: theme.spacing.xs,
  },
});
