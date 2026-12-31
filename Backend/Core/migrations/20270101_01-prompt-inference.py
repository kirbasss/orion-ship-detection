from yoyo import step

__depends__ = {'20250413_01_ZhviF-create-prompts-index-id-created-at'}

steps = [
    step(
        'ALTER TABLE prompts ADD COLUMN source_name VARCHAR(255), ADD COLUMN inference JSONB',
        'ALTER TABLE prompts DROP COLUMN inference, DROP COLUMN source_name',
    ),
]
