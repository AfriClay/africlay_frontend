import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Star } from 'lucide-react-native';
import { theme } from '../../theme';

interface RatingBadgeProps {
  rating: number;
  reviewCount?: number;
  sample?: boolean;
}

export const RatingBadge: React.FC<RatingBadgeProps> = ({ rating, reviewCount, sample = false }) => (
  <View style={styles.root} accessible accessibilityLabel={`${sample ? 'Sample rating: ' : ''}${rating.toFixed(1)} out of 5 stars${reviewCount ? ` from ${reviewCount} ${sample ? 'sample' : 'customer'} reviews` : ''}`}>
    <Star size={14} color={theme.colors.secondary.DEFAULT} fill={theme.colors.secondary.DEFAULT} />
    <Text style={styles.rating}>{rating.toFixed(1)}</Text>
    {reviewCount ? <Text style={styles.meta}> ({reviewCount})</Text> : null}
    {sample ? <Text style={styles.sample}>Sample</Text> : null}
  </View>
);

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rating: {
    marginLeft: theme.spacing.xs,
    color: theme.colors.ink,
    fontSize: theme.typography.body.fontSize,
    fontWeight: '600',
  },
  meta: {
    marginLeft: theme.spacing.xs,
    color: theme.colors.muted,
    fontSize: theme.typography.small.fontSize,
  },
  sample: {
    marginLeft: theme.spacing.xs,
    color: theme.colors.muted,
    fontSize: theme.typography.small.fontSize,
  },
});
