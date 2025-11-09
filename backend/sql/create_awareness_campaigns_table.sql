-- Create Awareness_Campaigns table for tracking Community of Interest (COI) outreach
-- Grant Objective 2: Student Retention - COI Impact metric
-- Target: 500 students yearly

CREATE TABLE Awareness_Campaigns (
    CampaignID INT IDENTITY(1,1) PRIMARY KEY,
    CampaignDate DATE NOT NULL,
    Description NVARCHAR(500) NOT NULL,
    CampaignSize INT NOT NULL, -- Number of students reached
    Method NVARCHAR(200) NOT NULL, -- Delivery method (e.g., 'Email', 'Social Media', 'In-Person', 'Virtual Event')
    GrantYear INT NOT NULL, -- Grant year (1-5, based on 10/01 to 09/30 cycle)
    Notes NVARCHAR(MAX) NULL,
    CreatedBy NVARCHAR(200) NULL,
    CreatedDate DATETIME2 DEFAULT GETDATE(),
    ModifiedBy NVARCHAR(200) NULL,
    ModifiedDate DATETIME2 DEFAULT GETDATE(),
    IsActive BIT DEFAULT 1
);

-- Add indexes for common queries
CREATE INDEX IX_Awareness_Campaigns_GrantYear ON Awareness_Campaigns(GrantYear);
CREATE INDEX IX_Awareness_Campaigns_CampaignDate ON Awareness_Campaigns(CampaignDate);
CREATE INDEX IX_Awareness_Campaigns_IsActive ON Awareness_Campaigns(IsActive);

-- Add comments
EXEC sp_addextendedproperty
    @name = N'MS_Description',
    @value = N'Tracks Community of Interest (COI) awareness campaigns for Grant Objective 2',
    @level0type = N'SCHEMA', @level0name = 'dbo',
    @level1type = N'TABLE',  @level1name = 'Awareness_Campaigns';

EXEC sp_addextendedproperty
    @name = N'MS_Description',
    @value = N'Grant year: 1=2021-2022, 2=2022-2023, 3=2023-2024, 4=2024-2025, 5=2025-2026',
    @level0type = N'SCHEMA', @level0name = 'dbo',
    @level1type = N'TABLE',  @level1name = 'Awareness_Campaigns',
    @level2type = N'COLUMN', @level2name = 'GrantYear';

-- Sample data (optional - for testing)
-- INSERT INTO Awareness_Campaigns (CampaignDate, Description, CampaignSize, Method, GrantYear, CreatedBy)
-- VALUES
--     ('2024-09-15', 'Fall 2024 STEM Welcome Event', 150, 'In-Person', 4, 'system'),
--     ('2024-10-01', 'Grant Year 5 Kickoff Email Campaign', 500, 'Email', 5, 'system'),
--     ('2024-10-15', 'Social Media STEM Awareness Week', 800, 'Social Media', 5, 'system');

PRINT 'Awareness_Campaigns table created successfully';
