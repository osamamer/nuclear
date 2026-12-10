use super::*;

fn pseudo_random(size: usize, seed: u32) -> Vec<u8> {
    let mut state = seed;
    (0..size)
        .map(|_| {
            state = state.wrapping_mul(1_103_515_245).wrapping_add(12_345);
            (state >> 24) as u8
        })
        .collect()
}

fn blockmap_of(data: &[u8]) -> Blockmap {
    let mut offset = 0;
    let chunks = chunk_lengths(data)
        .into_iter()
        .map(|length| {
            let hash = chunk_hash(&data[offset..offset + length]);
            offset += length;
            (length, hash)
        })
        .collect();
    Blockmap {
        size: data.len(),
        sha256: sha256_hex(data),
        chunks,
    }
}

fn assemble(old: &[u8], new: &[u8], pieces: &[Piece]) -> Vec<u8> {
    pieces
        .iter()
        .flat_map(|piece| match piece {
            Piece::Reuse { from, length } => old[*from..*from + *length].to_vec(),
            Piece::Fetch { from, length } => new[*from..*from + *length].to_vec(),
        })
        .collect()
}

#[test]
fn chunks_match_the_release_script() {
    let data = pseudo_random(1 << 20, 1);
    let lengths = chunk_lengths(&data);
    assert_eq!(lengths.len(), 15);
    assert_eq!(&lengths[..6], &[53832, 25996, 77797, 127127, 19000, 58743]);
    assert_eq!(
        chunk_hash(&data[..lengths[0]]),
        "64f2a0951efdbf4026c7d22626f60c70"
    );
}

#[test]
fn reuses_everything_when_nothing_changed() {
    let data = pseudo_random(1 << 20, 7);
    let pieces = plan(&data, &blockmap_of(&data));
    assert_eq!(fetched_bytes(&pieces), 0);
    assert_eq!(assemble(&data, &data, &pieces), data);
}

#[test]
fn fetches_only_around_a_small_change() {
    let old = pseudo_random(2 << 20, 3);
    let mut new = old.clone();
    new.splice(1_000_000..1_000_000, b"a few new bytes".iter().copied());
    let pieces = plan(&old, &blockmap_of(&new));
    assert!(fetched_bytes(&pieces) < 2 * MAX_CHUNK);
    assert_eq!(assemble(&old, &new, &pieces), new);
}
